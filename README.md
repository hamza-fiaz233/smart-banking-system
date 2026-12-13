# SmartBank — Islamic & conventional digital banking

A full-stack app on top of the supplied MySQL 8.0 database (`database/smartbank.sql`, **untouched**).
The database is the source of truth: balances, loan outstanding amounts, savings round-ups, fraud alerts and the audit trail are
all written by its triggers and stored procedures; the Node API only calls them.

**Stack:** MySQL 8.0 · Node 20+ / Express / mysql2 (pool, parameterised queries, no ORM) / zod / JWT + bcrypt · React 18 + Vite + Tailwind + Recharts.

## Quick start (3 commands)

```bash
docker compose up -d      # MySQL 8.0, loads both SQL files on first start (takes ~20-40 s)
npm run setup             # installs dependencies, creates .env files, seeds demo users (waits for MySQL)
npm run dev               # API http://localhost:5000  ·  Web http://localhost:5173
```

### Without Docker (local MySQL 8.0 + Workbench)

1. Install **MySQL 8.0** and start it. Open **MySQL Workbench** and connect as `root`.
2. `File → Open SQL Script…` → `database/smartbank.sql` → run it (lightning bolt, whole script). It creates the `smartbank` database.
3. Open and run `database/smartbank_auth.sql`. It adds the `App_User` login table and a least-privilege DB account `smartbank_app` (password `SmartBankApp@2026`).
4. In a terminal at the project root: `npm run setup`. It creates `server/.env` from `server/.env.example`
   (defaults already match step 3; edit `DB_HOST`/`DB_PORT` if your MySQL is elsewhere), then seeds the demo users.
   If it says MySQL is unreachable, fix `server/.env` and run `npm run seed:users`.
5. `npm run dev`.

Requirements: Node.js 20+, npm 9+ (workspaces). If the API cannot reach MySQL, or a required stored procedure/table is missing, it **exits at startup with a plain-English message** saying what to fix.

## Demo logins

| Username | Password | Role | Linked to |
|---|---|---|---|
| `admin` | `Admin@123` | ADMIN | Employee 1 – Imran Qureshi |
| `teller` | `Teller@123` | TELLER | Employee 3 – Bilal Ahmed |
| `ali` | `Customer@123` | CUSTOMER | Customer 1 – Ali Raza |
| `ayesha` | `Customer@123` | CUSTOMER | Customer 2 – Ayesha Siddiqui |
| `muhammad`, `fatima`, `ahmed`, `sara`, `usman`, `zoya`, `bilal`, `hina`, `kashif`, `mariam`, `taimoor`, `rida`, `saad` | `Customer@123` | CUSTOMER | the other 13 seeded customers (lowercase first name) |

Passwords are bcrypt-hashed at seed time (`npm run seed:users`, safe to re-run – it resets the demo passwords). No hash is stored in any SQL file.

## Zakat Guardian (the distinctive feature)

Under the bank's rule (`fn_zakat_eligible`), one transaction that leaves an account below the Nisab restarts the 354-day Zakat clock, and topping up afterwards does **not** undo it.
Most apps only tell you this after the fact, if at all. The Guardian (`GET /api/my/zakat/guardian`, shown on the Zakat page and inside Transfer) tells the customer **before** it happens:

* **Safe to spend:** balance minus Nisab, per account, without resetting the Zakat year.
* **What reset it:** the exact transaction (type, amount, date, balance left) that last dropped the balance below the Nisab.
* **When it qualifies again:** the date and days remaining (latest of "account old enough" and "the dip leaves the 354-day window").
* **Warning before a transfer** that would restart the clock (it can still be sent).

It is read-only and mirrors the database rule exactly; a test compares its verdict with `fn_zakat_eligible()` for every account of two customers and proves that overspending flips an account to "not eligible" and that a later top-up does not restore it.
**Prior art (researched Dec 2026):** hawl tracking and "safe to spend" figures each already exist. Standalone Zakat apps (ZakatPlanner, Zakati, HalalWallet, Deenomics, Amanah Budget) track the hawl, general budgeting apps (PocketGuard) show a safe-to-spend number, and some Malaysian Islamic banks (Maybank Islamic, Bank Islam) run hawl-based Zakat on savings inside the bank. What I did **not** find is a warning raised inside the bank's own transfer screen, naming the exact transaction that broke the hawl and the date the account qualifies again. That is a narrow claim based on a limited search, not proof that nobody has it.

**Fiqh caveat:** the rule "any dip below the Nisab restarts the year" is the stricter view (Shafi'i, Maliki, Hanbali); the Hanafi view tolerates temporary dips. The database script hard-codes the strict rule, so the Guardian follows it. It has not been reviewed by a Shariah scholar; a madhab setting would be the honest next step.

## Notifications & motion

* **Notification centre (the bell):** `GET /api/notifications` derives alerts from data the bank already holds (nothing is written, `smartbank.sql` is untouched). Customers see money received/spent, flagged activity, loan decisions, installments due or overdue, and Zakat-year restarts. Admins see open fraud alerts and loans with missed installments. Tellers get an empty list.
* **Live:** the bell polls every 10 s (and immediately after any change you make). A new item rings the bell, pops a badge, shows a toast, and, if you allow it, a desktop notification when the tab is in the background. "Read" state is remembered per user in the browser only.
* **Motion:** page transitions, staggered cards, a count-up balance, animated progress bars and credit-score gauge, a self-drawing success checkmark, shimmer loading skeletons, modal/toast transitions, hover lift and button press feedback. Everything respects the OS "reduce motion" setting.

## What each role can do

| | Customer | Teller | Admin |
|---|---|---|---|
| Own accounts, statements, spending, savings goals, cards, beneficiaries, transfers, loans (apply/pay), Zakat, credit score, profile | ✅ own data only | – | – |
| Search customers, register customer, open account, cash deposit / withdrawal / POS payment, view any statement | – | ✅ | ✅ |
| Approve loans (portfolio), Zakat run, audit log, fraud queue, branch dashboard, credit ratings, user management | – | ❌ | ✅ |

Customer ownership is enforced **on the server for every ID** (`account_id`, `loan_id`, `goal_id`, `beneficiary_id`) and every customer query carries `WHERE customer_id = ?`. Another customer's account returns **403** (a missing account also returns 403, so IDs can't be enumerated).

## API (prefix `/api`, JSON, `Authorization: Bearer <token>`)

| Method & path | Role | Backed by |
|---|---|---|
| `POST /auth/login` (rate-limited), `GET /auth/me` | any | `App_User`, bcrypt, JWT |
| `GET /my/accounts` · `GET /my/accounts/:id/transactions?page&pageSize` · `GET /my/transactions/recent` | customer | tables (owner-filtered) |
| `GET /my/accounts/:id/statement?year&month` | customer | `sp_monthly_statement` (3 result sets) |
| `GET /my/spending` | customer | `vw_monthly_spending WHERE customer_id=?` |
| `GET /my/savings`, `POST /my/savings`, `PUT /my/savings/:id` | customer | `vw_savings_progress` + `Savings_Goal` (never writes `saved_amount`) |
| `GET /my/cards` | customer | `Card` (masked to last 4) |
| `GET/POST /my/beneficiaries`, `DELETE /my/beneficiaries/:id` | customer | `Beneficiary` |
| `POST /my/transfer` | customer | `sp_fund_transfer` (verifies source ownership) |
| `GET /my/loans`, `GET /my/loans/:id/installments` | customer | `Loan`, `Loan_Installment` |
| `POST /my/loans/apply` | customer | `sp_loan_approval` (approver = branch manager) |
| `POST /my/loans/:id/installments/:no/pay` | customer | one DB transaction: `Transactions` insert + `Loan_Installment.paid_on` |
| `GET /my/zakat/guardian` | customer | read-only: `fn_zakat_eligible`, `Transactions`, `fn_nisab` |
| `GET /my/zakat`, `POST /my/zakat/:accountId/calculate` | customer | `fn_nisab`, `vw_zakat_status`, `Zakat_Record`, `sp_calculate_zakat` |
| `GET /my/credit-score` · `GET/PATCH /my/profile` | customer | `vw_credit_rating` (`fn_credit_score`) · `Customer` |
| `GET /customers?search&page` · `GET /customers/:id` · `PATCH /customers/:id` | teller, admin | `Customer`, `vw_customer_portfolio` |
| `POST /customers` (register + optional first account) · `POST /accounts` | teller, admin | one DB transaction |
| `POST /transactions` (DEPOSIT / WITHDRAWAL / PAYMENT) | teller, admin | `sp_post_transaction` |
| `GET /accounts/:id`, `/accounts/:id/statement`, `/accounts/:id/transactions` | teller, admin | `sp_monthly_statement` |
| `GET /admin/dashboard` | admin | `vw_branch_performance` + totals |
| `GET /admin/fraud-alerts?status`, `PATCH /admin/fraud-alerts/:id` | admin | `vw_open_fraud_alerts`; status → REVIEWED / FALSE_POSITIVE / CONFIRMED |
| `GET /admin/loans?status`, `GET /admin/loans/:id` | admin | `vw_loan_portfolio` |
| `GET /admin/audit-log?page&pageSize&table&from&to` | admin | `Audit_Log` |
| `POST /admin/zakat/run` | admin | `sp_zakat_run_all` |
| `GET /admin/credit-ratings` | admin | `vw_credit_rating` |
| `GET/POST /admin/users`, `PATCH /admin/users/:id` | admin | `App_User` |
| `GET /notifications` | any logged-in | derived from `Transactions`, `Fraud_Alert`, `Loan`, `Loan_Installment`, Zakat Guardian |
| `GET /meta/categories`, `/meta/account-types`, `/meta/branches`, `/meta/loan-types` | any logged-in | reference tables |

**Errors** are `{ "error": { "message", "code", "fields?" } }`. Triggers/procedures that `SIGNAL SQLSTATE '45000'` come back as **400 with the database's own MESSAGE_TEXT**.
Procedures that report failure in their OUT parameter are classified: `FAILED…`/`ERROR…` → **400**; business outcomes (`REJECTED…`, `NOT ELIGIBLE…`, "already recorded") → **200 with `success:false`** so the UI can show the decision.

## Design decisions & assumptions

* **Money is never a JS float.** The pool uses `dateStrings:true`, `decimalNumbers:false`, big numbers as strings; DECIMALs travel as exact strings and are only formatted in the UI (`Rs. 1,234,567.00`). Amount inputs are validated as `^\d{1,13}(\.\d{1,2})?$` and > 0.
* **Procedures with OUT parameters** run on one checked-out connection: `CALL sp(..., @sb_out)` → `SELECT @sb_out` → release.
* **Installment payment** inserts the `LOAN_PAYMENT` row in `Transactions` directly (category *Loan Repayment*) and then sets `paid_on = CURDATE()`, inside one transaction. `sp_post_transaction` can't be used here because it `START TRANSACTION`s internally and would implicitly commit the outer transaction. Only the oldest PENDING/MISSED installment is accepted.
* **Account numbers:** `PK36SBNK` + branch(2) + type(2) + 12-digit sequence. The sequence equals `account_id` (as in the seed data): the row is inserted with a unique placeholder and renamed from `LAST_INSERT_ID()` in the same transaction, so it is collision-safe.
* **Loan rates** are decided by the server (Personal 16 %, Home 11 %, Auto 14 %, Business 13 %, Education 10 %); customers only choose type, amount and tenure. The approver for self-service applications is `Branch.manager_id` of the customer's branch. The live EMI preview uses the same formula as the procedure.
* **Opening deposits** for new customers/accounts go through `sp_post_transaction` *after* the registration transaction commits (the procedure commits on its own). If the deposit fails, the account still exists and the UI says so.
* **Teller scope:** deposits, withdrawals and POS-style payments (needed to exercise round-up and fraud rules). Tellers register customers only at their own branch.
* **CNIC** is masked everywhere (same masking as Q20) except the customer detail screen for teller/admin; **card numbers** are never sent (only last 4).
* **Beneficiaries at other banks** can be saved but not paid (there is no destination account in the database).
* **DB account:** the API connects as `smartbank_app` (SELECT/INSERT/UPDATE/DELETE/EXECUTE only). `DB_ALLOW_PUBLIC_KEY=true` is set because MySQL 8's default `caching_sha2_password` needs it on a non-TLS local connection; use TLS and set it to `false` for a remote database.
* `docker-compose.yml` uses root password `smartbank_root` — demo only.

## Findings about `smartbank.sql` (limits & surprises)

1. **The script executes its own test section when loaded** (Section 13): it posts transactions, runs a transfer, **records 2026 Zakat for 7 accounts**, approves loan #11 and creates rejected loans #12–#13, and raises fraud alerts #4–#6. So on a fresh database *Zakat for account 1 is already "recorded for 2026"* and the dashboard isn't pristine. The automated tests delete current-year `Zakat_Record` rows first to exercise the "success" path.
2. **`fn_nisab()` is a fixed value (Rs. 450,000.00)** – no table or setting; gold/silver price changes need a code change. Old records keep their own `nisab_value` (2025 used 400,000).
3. **`sp_post_transaction`, `sp_fund_transfer` and `sp_loan_approval` swallow errors** and return `FAILED (rolled back): <message>` / `ERROR…` through the OUT parameter instead of raising them, so the app must parse the text. `sp_calculate_zakat` uses un-prefixed messages for "already recorded" / "Account not found".
4. **All procedures manage their own transaction** (implicit commit), so they cannot be composed inside a caller's transaction.
5. **"NOT ELIGIBLE" is one generic sentence.** The reasons shown in the UI (business account, not active, below Nisab, under 354 days, dipped below Nisab) are derived by the API from the same rules.
6. **Zakat has no payment step:** records stay `CALCULATED`; no procedure moves them to `PAID`.
7. **Several views have no customer key** (`vw_savings_progress`, `vw_zakat_status`, `vw_loan_portfolio`, `vw_open_fraud_alerts`), so the API joins back to `Account`/`Savings_Goal` to filter by owner.
8. **`Audit_Log.changed_by` is `USER()`** – the *database* account (`smartbank_app@host`), not the logged-in bank user.
9. Triggers block only **FROZEN/CLOSED** accounts; DORMANT accounts can still transact. Fraud rule R3 (new city) compares against the transaction city, so a teller posting from a branch in another city can raise a LOW alert.
10. `sp_loan_approval` trusts the caller for the interest rate and only discovers a bad `emp_id` through the FK error.
11. **`fn_zakat_eligible` counts any transaction whose `balance_after` is below the Nisab, including deposits.** A deposit that lands while the balance is still below the Nisab therefore pushes the qualifying date back, even though it cannot have "caused" the restart. The Guardian keeps the database's date and separately names the debit that actually crossed the Nisab.
12. The stored `Customer.credit_score` and the live `fn_credit_score` differ (e.g. Ali 825 vs 875); the UI shows the live score and the stored one.

## Tests

```bash
npm test      # Jest + supertest against a real MySQL (needs the DB loaded and users seeded)
```

48 tests: authentication, role/ownership authorization, transfers (success, FROZEN account 19 with both balances unchanged, insufficient funds, validation, beneficiaries) and the business scenarios (withdrawal > balance rejected, Rs. 1,240 round-up of Rs. 60, HIGH_AMOUNT fraud alert, loan approval and rejection, atomic installment payment incl. rollback, Zakat success / not eligible, Zakat Guardian, notifications, audit-log UPDATE after a profile change, registration and account-number format). Run them on a freshly loaded database; they modify data.

## Screenshots

Captured from the running app (headless Chromium) in `docs/screenshots/`:

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Customer dashboard](docs/screenshots/02-customer-dashboard.png) |
| ![Transfer confirm](docs/screenshots/03-transfer-confirm.png) | ![Frozen account failure](docs/screenshots/04-transfer-failed.png) |
| ![Spending](docs/screenshots/05-spending.png) | ![Loan apply with live EMI](docs/screenshots/06-loan-apply.png) |
| ![Zakat](docs/screenshots/07-zakat.png) | ![Savings goals](docs/screenshots/08-savings.png) |
| ![Statement](docs/screenshots/09-statement.png) | ![Mobile](docs/screenshots/10-mobile-dashboard.png) |
| ![Teller customers](docs/screenshots/11-teller-customers.png) | ![Inline validation](docs/screenshots/12-register-validation.png) |
| ![Admin dashboard](docs/screenshots/13-admin-dashboard.png) | ![Fraud queue](docs/screenshots/14-fraud-queue.png) |
| ![Audit log](docs/screenshots/15-audit-log.png) | ![Users](docs/screenshots/16-admin-users.png) |
| ![Zakat Guardian](docs/screenshots/17-zakat-guardian.png) | ![Transfer warning](docs/screenshots/18-transfer-zakat-warning.png) |
| ![Notification toast](docs/screenshots/19-notification-toast.png) | ![Notification panel](docs/screenshots/20-notification-panel.png) |
| ![Success animation](docs/screenshots/21-success-animation.png) | ![Admin notifications](docs/screenshots/22-admin-notifications.png) |

## Troubleshooting

| Symptom | Fix |
|---|---|
| API exits with *Cannot connect to MySQL…* | Start MySQL (`docker compose up -d`, wait for `healthy`: `docker compose ps`), check `DB_HOST/PORT/USER/PASSWORD` in `server/.env`. |
| *Required stored routines are missing* | `smartbank.sql` didn't finish. Re-run the whole file (Docker: `docker compose down -v && docker compose up -d`). |
| *Required tables are missing: App_User* | Run `database/smartbank_auth.sql` after `smartbank.sql`. |
| `Access denied for user 'smartbank_app'` | `smartbank_auth.sql` wasn't run, or the password in `server/.env` differs. |
| *RSA public key is not available* / `caching_sha2_password` error | Keep `DB_ALLOW_PUBLIC_KEY=true` in `server/.env` (default). |
| Login says *Wrong username or password* | Run `npm run seed:users` (re-creates/reset demo passwords). |
| *Too many login attempts* | Rate limit (10 / 15 min / IP): wait, or raise `LOGIN_RATE_MAX` in `server/.env`. |
| Port 3306 / 5000 / 5173 busy | Stop the other service, or change `PORT` (API) and `VITE_PROXY_TARGET` (web). |
| Web page loads but every call says *Cannot reach the server* | The API isn't running; check the `api` output of `npm run dev`. |
| Docker init didn't run | The data volume already existed. `docker compose down -v` deletes it and re-initialises. |
| Zakat for account 1 says "already recorded" | Expected on a fresh load – see finding 1. |
