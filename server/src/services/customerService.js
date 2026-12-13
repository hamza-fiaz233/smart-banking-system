const { pool, withConnection, withTransaction, callWithOut } = require('../config/db');
const { badRequest, notFound, forbidden } = require('../utils/errors');
const { classify } = require('../utils/procResult');
const { maskCard, maskCnic } = require('../utils/mask');
const { LOAN_TYPES } = require('../utils/loanTypes');
const { assertAccountOwner, assertLoanOwner } = require('./common');

const one = async (sql, p) => (await pool.execute(sql, p))[0][0];
const ratingBand = (s) => (s >= 750 ? 'EXCELLENT' : s >= 650 ? 'GOOD' : s >= 500 ? 'FAIR' : 'POOR');

/* ---------------------------------------------------------------- profile (fires the Customer audit trigger) */
async function getProfile(customerId) {
  const c = await one(`SELECT customer_id, full_name, cnic, dob, gender, phone, email, city, address, occupation, monthly_income, joined_on, status FROM Customer WHERE customer_id = ?`, [customerId]);
  return { ...c, cnic: maskCnic(c.cnic) };
}
async function updateProfile(customerId, b) {
  const cur = await one('SELECT phone, email, city, address, occupation FROM Customer WHERE customer_id = ?', [customerId]);
  const n = { ...cur, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) };
  await pool.execute('UPDATE Customer SET phone = ?, email = ?, city = ?, address = ?, occupation = ? WHERE customer_id = ?',
    [n.phone, n.email, n.city, n.address, n.occupation ?? null, customerId]);
  return getProfile(customerId);
}

/* ---------------------------------------------------------------- accounts */
async function listAccounts(customerId) {
  const [rows] = await pool.execute(
    `SELECT a.account_id, a.account_no, a.balance, a.status, a.open_date, a.last_zakat_date,
            t.type_name, t.category, t.profit_rate, t.min_balance, b.branch_name, fn_account_age(a.account_id) AS age
       FROM Account a JOIN Account_Type t ON t.type_id = a.type_id JOIN Branch b ON b.branch_id = a.branch_id
      WHERE a.customer_id = ? ORDER BY a.account_id`, [customerId]);
  return rows;
}

async function recentTransactions(customerId, limit) {
  const [rows] = await pool.query(
    `SELECT t.txn_id, t.account_id, a.account_no, t.txn_type, t.amount, t.balance_after, t.txn_date, t.description, tc.category_name
       FROM Transactions t JOIN Account a ON a.account_id = t.account_id
       JOIN Transaction_Category tc ON tc.category_id = t.category_id
      WHERE a.customer_id = ? ORDER BY t.txn_date DESC, t.txn_id DESC LIMIT ?`, [customerId, limit]);
  return rows;
}

/* ---------------------------------------------------------------- spending (vw_monthly_spending) */
async function spending(customerId) {
  const [rows] = await pool.execute(
    `SELECT spend_year, spend_month, category_name, total_spent, txn_count
       FROM vw_monthly_spending WHERE customer_id = ? ORDER BY spend_year, spend_month, total_spent DESC`, [customerId]);
  return rows;
}

/* ---------------------------------------------------------------- savings goals */
// vw_savings_progress has no customer/account column, so join back through Savings_Goal -> Account.
async function listGoals(customerId) {
  const [rows] = await pool.execute(
    `SELECT sp.goal_id, sp.goal_name, sp.target_amount, sp.saved_amount, sp.progress_pct, sp.remaining, sp.status,
            g.account_id, a.account_no, g.roundup_enabled, g.target_date
       FROM vw_savings_progress sp
       JOIN Savings_Goal g ON g.goal_id = sp.goal_id
       JOIN Account a ON a.account_id = g.account_id
      WHERE a.customer_id = ? ORDER BY sp.goal_id`, [customerId]);
  return rows.map((r) => ({ ...r, roundup_enabled: !!r.roundup_enabled }));
}

async function createGoal(customerId, b) {
  await assertAccountOwner(b.account_id, customerId);
  const [r] = await pool.execute(
    `INSERT INTO Savings_Goal (account_id, goal_name, target_amount, roundup_enabled, target_date) VALUES (?,?,?,?,?)`,
    [b.account_id, b.goal_name, b.target_amount, b.roundup_enabled ? 1 : 0, b.target_date || null]);
  return { goal_id: r.insertId };
}

// saved_amount and ACHIEVED are owned by the round-up trigger; the app never writes them.
async function updateGoal(customerId, goalId, b) {
  const goal = await one(
    `SELECT g.* FROM Savings_Goal g JOIN Account a ON a.account_id = g.account_id WHERE g.goal_id = ? AND a.customer_id = ?`, [goalId, customerId]);
  if (!goal) throw forbidden('This savings goal does not belong to you');
  if (goal.status === 'ACHIEVED' && b.status && b.status !== 'ACHIEVED') throw badRequest('An achieved goal cannot be changed');
  const target = b.target_amount ?? goal.target_amount;
  if (Number(target) < Number(goal.saved_amount)) throw badRequest('Target cannot be lower than the amount already saved');
  await pool.execute(
    `UPDATE Savings_Goal SET goal_name = ?, target_amount = ?, roundup_enabled = ?, target_date = ?, status = ? WHERE goal_id = ?`,
    [b.goal_name ?? goal.goal_name, target, (b.roundup_enabled ?? !!goal.roundup_enabled) ? 1 : 0,
      b.target_date === undefined ? goal.target_date : b.target_date, b.status ?? goal.status, goalId]);
  return { goal_id: goalId };
}

/* ---------------------------------------------------------------- cards (masked) */
async function listCards(customerId) {
  const [rows] = await pool.execute(
    `SELECT c.card_id, c.account_id, a.account_no, c.card_no, c.card_type, c.expiry_date, c.daily_limit, c.status, c.issued_on
       FROM Card c JOIN Account a ON a.account_id = c.account_id WHERE a.customer_id = ? ORDER BY c.card_id`, [customerId]);
  return rows.map(({ card_no, ...r }) => ({ ...r, card_no_masked: maskCard(card_no), last4: card_no.slice(-4) }));
}

/* ---------------------------------------------------------------- beneficiaries */
async function listBeneficiaries(customerId) {
  const [rows] = await pool.execute(
    `SELECT b.beneficiary_id, b.beneficiary_name, b.beneficiary_account_no, b.bank_name, b.nickname, b.added_on,
            (SELECT a.account_id FROM Account a WHERE a.account_no = b.beneficiary_account_no) AS smartbank_account_id
       FROM Beneficiary b WHERE b.customer_id = ? ORDER BY b.beneficiary_id`, [customerId]);
  return rows.map((r) => ({ ...r, is_smartbank: r.smartbank_account_id != null }));
}
async function addBeneficiary(customerId, b) {
  const [r] = await pool.execute(
    `INSERT INTO Beneficiary (customer_id, beneficiary_name, beneficiary_account_no, bank_name, nickname, added_on) VALUES (?,?,?,?,?,CURDATE())`,
    [customerId, b.beneficiary_name, b.beneficiary_account_no, b.bank_name, b.nickname || null]);
  return { beneficiary_id: r.insertId };
}
async function deleteBeneficiary(customerId, id) {
  const [r] = await pool.execute('DELETE FROM Beneficiary WHERE beneficiary_id = ? AND customer_id = ?', [id, customerId]);
  if (!r.affectedRows) throw notFound('Beneficiary not found');
}

/* ---------------------------------------------------------------- transfer (sp_fund_transfer) */
async function transfer(customerId, b) {
  const src = await assertAccountOwner(b.from_account_id, customerId); // never trust the client's ID
  let destNo = b.to_account_no;
  if (b.beneficiary_id) {
    const ben = await one('SELECT beneficiary_account_no FROM Beneficiary WHERE beneficiary_id = ? AND customer_id = ?', [b.beneficiary_id, customerId]);
    if (!ben) throw forbidden('This beneficiary does not belong to you');
    destNo = ben.beneficiary_account_no;
  }
  const dest = await one('SELECT account_id, account_no FROM Account WHERE account_no = ?', [destNo]);
  if (!dest) throw badRequest('Destination is not a SmartBank account. Transfers to other banks are not supported here.');
  const cust = await one('SELECT city FROM Customer WHERE customer_id = ?', [customerId]);

  return withConnection(async (conn) => {
    const { result } = await callWithOut(conn, 'sp_fund_transfer', [src.account_id, dest.account_id, b.amount, cust.city, b.channel]);
    const c = classify(result);
    return { success: c.ok, status: c.kind, message: c.message, detail: c.raw, from_account_id: src.account_id, to_account_no: dest.account_no, amount: b.amount, hardFail: c.hardFail };
  });
}

/* ---------------------------------------------------------------- loans */
async function listLoans(customerId) {
  const [rows] = await pool.execute(
    `SELECT l.*, (SELECT COUNT(*) FROM Loan_Installment i WHERE i.loan_id = l.loan_id AND i.paid_on IS NOT NULL) AS installments_paid,
            (SELECT MIN(i.installment_no) FROM Loan_Installment i WHERE i.loan_id = l.loan_id AND i.paid_on IS NULL AND i.status IN ('PENDING','MISSED')) AS next_installment_no
       FROM Loan l WHERE l.customer_id = ? ORDER BY l.loan_id DESC`, [customerId]);
  return rows;
}
async function loanInstallments(customerId, loanId) {
  const loan = await assertLoanOwner(loanId, customerId);
  const [items] = await pool.execute(
    `SELECT installment_id, installment_no, due_date, amount_due, amount_paid, paid_on, status
       FROM Loan_Installment WHERE loan_id = ? ORDER BY installment_no`, [loanId]);
  return { loan, installments: items };
}

async function applyLoan(customerId, b) {
  await assertAccountOwner(b.account_id, customerId);
  const mgr = await one(
    `SELECT br.manager_id FROM Customer c JOIN Branch br ON br.branch_id = c.branch_id WHERE c.customer_id = ?`, [customerId]);
  if (!mgr || !mgr.manager_id) throw badRequest('Your branch has no manager assigned, so the application cannot be reviewed');
  const rate = LOAN_TYPES[b.loan_type].annual_rate;
  return withConnection(async (conn) => {
    const { result } = await callWithOut(conn, 'sp_loan_approval',
      [customerId, b.account_id, b.loan_type, b.principal, rate, b.tenure_months, mgr.manager_id]);
    const c = classify(result);
    const m = /Loan #(\d+)/.exec(result || '');
    return {
      success: c.ok, approved: c.kind === 'APPROVED', status: c.kind, decision: c.raw, message: c.message,
      loan_id: m ? Number(m[1]) : null, annual_rate: rate, hardFail: c.hardFail,
    };
  });
}

/** Pay the oldest unpaid installment: ONE DB transaction (debit via Transactions trigger + mark installment paid). */
async function payInstallment(customerId, loanId, installmentNo, accountId) {
  const loan = await assertLoanOwner(loanId, customerId);
  await assertAccountOwner(accountId, customerId);
  if (loan.status !== 'ACTIVE') throw badRequest(`This loan is ${loan.status.toLowerCase()}, installments cannot be paid`);
  const cust = await one('SELECT city FROM Customer WHERE customer_id = ?', [customerId]);

  return withTransaction(async (conn) => {
    const [[next]] = await conn.execute(
      `SELECT installment_id, installment_no, amount_due, due_date FROM Loan_Installment
        WHERE loan_id = ? AND paid_on IS NULL AND status IN ('PENDING','MISSED')
        ORDER BY installment_no LIMIT 1 FOR UPDATE`, [loanId]);
    if (!next) throw badRequest('This loan has no unpaid installments');
    if (next.installment_no !== installmentNo) throw badRequest(`Only the oldest unpaid installment can be paid (installment #${next.installment_no})`);
    const [[cat]] = await conn.execute(`SELECT category_id FROM Transaction_Category WHERE category_name = 'Loan Repayment'`);
    // sp_post_transaction would COMMIT on its own and break atomicity, so insert directly: the BEFORE INSERT trigger
    // does the balance / frozen checks and the AFTER INSERT trigger updates Account.balance.
    await conn.execute(
      `INSERT INTO Transactions (account_id, category_id, txn_type, amount, city, channel, description) VALUES (?,?,?,?,?,?,?)`,
      [accountId, cat.category_id, 'LOAN_PAYMENT', next.amount_due, cust.city, 'ONLINE', `Loan #${loanId} installment #${installmentNo}`]);
    await conn.execute('UPDATE Loan_Installment SET paid_on = CURDATE() WHERE installment_id = ?', [next.installment_id]);
    const [[inst]] = await conn.execute('SELECT installment_no, amount_paid, paid_on, status FROM Loan_Installment WHERE installment_id = ?', [next.installment_id]);
    const [[l]] = await conn.execute('SELECT status, outstanding_amount FROM Loan WHERE loan_id = ?', [loanId]);
    const [[acc]] = await conn.execute('SELECT balance FROM Account WHERE account_id = ?', [accountId]);
    return { success: true, message: `Installment #${installmentNo} paid`, installment: inst, loan_status: l.status, outstanding_amount: l.outstanding_amount, account_balance: acc.balance };
  });
}

/* ---------------------------------------------------------------- zakat */
async function zakatReasons(a, nisab) {
  const reasons = [];
  if (!a.zakat_applicable) reasons.push('This account type (business) is not subject to Zakat.');
  if (a.status !== 'ACTIVE') reasons.push(`Account status is ${a.status}; only ACTIVE accounts qualify.`);
  if (Number(a.balance) < Number(nisab)) reasons.push('Current balance is below the Nisab.');
  if (a.days_open < 354) reasons.push(`Account is only ${a.days_open} days old; a full lunar year (354 days) is required.`);
  const [[{ dips }]] = await pool.execute(
    `SELECT COUNT(*) AS dips FROM Transactions WHERE account_id = ? AND txn_date >= DATE_SUB(CURDATE(), INTERVAL 354 DAY) AND balance_after < ?`,
    [a.account_id, nisab]);
  if (Number(dips) > 0 && a.zakat_applicable && a.status === 'ACTIVE') reasons.push('Balance dipped below the Nisab during the last lunar year.');
  return reasons;
}

async function zakatOverview(customerId) {
  const [[{ nisab }]] = await pool.execute('SELECT fn_nisab() AS nisab');
  const [accs] = await pool.execute(
    `SELECT z.account_id, z.account_no, z.balance, z.zakat_eligible, z.zakat_if_eligible, a.status, a.open_date, a.last_zakat_date,
            t.type_name, t.zakat_applicable, DATEDIFF(CURDATE(), a.open_date) AS days_open,
            (SELECT zr.zakat_amount FROM Zakat_Record zr WHERE zr.account_id = a.account_id AND zr.zakat_year = YEAR(CURDATE())) AS this_year_amount
       FROM vw_zakat_status z JOIN Account a ON a.account_id = z.account_id JOIN Account_Type t ON t.type_id = a.type_id
      WHERE a.customer_id = ? ORDER BY z.account_id`, [customerId]);
  const year = new Date().getFullYear();
  const accounts = [];
  for (const a of accs) {
    const eligible = !!a.zakat_eligible;
    const done = a.this_year_amount != null;
    accounts.push({
      account_id: a.account_id, account_no: a.account_no, type_name: a.type_name, balance: a.balance, status: a.status,
      eligible, already_calculated: done, zakat_if_eligible: a.zakat_if_eligible, this_year_amount: a.this_year_amount,
      reasons: eligible ? [] : await zakatReasons({ ...a }, nisab),
    });
  }
  const [history] = await pool.execute(
    `SELECT zr.zakat_id, zr.account_id, a.account_no, zr.zakat_year, zr.balance_assessed, zr.nisab_value, zr.zakat_amount, zr.calculated_on, zr.status
       FROM Zakat_Record zr JOIN Account a ON a.account_id = zr.account_id WHERE a.customer_id = ? ORDER BY zr.zakat_year DESC, zr.account_id`, [customerId]);
  return { nisab, year, rate_percent: '2.5', accounts, history };
}

async function calculateZakat(customerId, accountId) {
  await assertAccountOwner(accountId, customerId);
  return withConnection(async (conn) => {
    const { result } = await callWithOut(conn, 'sp_calculate_zakat', [accountId]);
    const c = classify(result);
    let status = c.kind;
    if (/already recorded/i.test(result)) status = 'ALREADY_RECORDED';
    let reasons = [];
    if (status === 'NOT_ELIGIBLE') {
      const [[{ nisab }]] = await conn.execute('SELECT fn_nisab() AS nisab');
      const [[a]] = await conn.execute(
        `SELECT a.account_id, a.balance, a.status, t.zakat_applicable, DATEDIFF(CURDATE(), a.open_date) AS days_open
           FROM Account a JOIN Account_Type t ON t.type_id = a.type_id WHERE a.account_id = ?`, [accountId]);
      reasons = await zakatReasons(a, nisab);
    }
    return { success: c.ok, status, message: c.raw, reasons, hardFail: c.hardFail };
  });
}


/* ---------------------------------------------------------------- zakat guardian (read-only, mirrors fn_zakat_eligible) */
/** For every account: how much can be spent without resetting the Zakat year, what reset it last time, and when it qualifies again. */
async function zakatGuardian(customerId) {
  const [[{ nisab }]] = await pool.execute('SELECT fn_nisab() AS nisab');
  const [accs] = await pool.execute(
    `SELECT a.account_id, a.account_no, a.balance, a.status, a.open_date, t.type_name, t.zakat_applicable,
            fn_zakat_eligible(a.account_id) AS eligible_now,
            DATE_ADD(a.open_date, INTERVAL 354 DAY) AS age_ok_on, CURDATE() AS today
       FROM Account a JOIN Account_Type t ON t.type_id = a.type_id WHERE a.customer_id = ? ORDER BY a.account_id`, [customerId]);
  const out = [];
  for (const a of accs) {
    // the most recent transaction inside the 354-day window that left the balance under the Nisab
    const [dips] = await pool.execute(
      `SELECT txn_id, txn_type, amount, balance_after, txn_date, description, DATE_ADD(DATE(txn_date), INTERVAL 355 DAY) AS clears_on
         FROM Transactions WHERE account_id = ? AND txn_date >= DATE_SUB(CURDATE(), INTERVAL 354 DAY) AND balance_after < ?
        ORDER BY txn_date DESC, txn_id DESC LIMIT 1`, [a.account_id, nisab]);
    const dip = dips[0] || null;
    // The CAUSE: a debit that took the balance from at-or-above the Nisab to below it. (A deposit that merely lands while the
    // balance is still low never "restarts" anything by itself, but under the database rule it still pushes the date back.)
    let cause = null;
    if (dip) {
      const [c] = await pool.execute(
        `SELECT txn_id, txn_type, amount, balance_after, txn_date, description FROM Transactions
          WHERE account_id = ? AND txn_date >= DATE_SUB(CURDATE(), INTERVAL 354 DAY) AND balance_after < ? AND balance_after + amount >= ?
            AND txn_type NOT IN ('DEPOSIT','TRANSFER_IN') ORDER BY txn_date DESC, txn_id DESC LIMIT 1`, [a.account_id, nisab, nisab]);
      cause = c[0] || null;
    }
    const bal = Number(a.balance); const n = Number(nisab);
    const base = { account_id: a.account_id, account_no: a.account_no, type_name: a.type_name, balance: a.balance, nisab, last_dip: dip, cause };
    if (!a.zakat_applicable) { out.push({ ...base, state: 'EXEMPT', safe_to_spend: '0.00', message: 'Business accounts are not subject to Zakat.' }); continue; }
    if (a.status !== 'ACTIVE') { out.push({ ...base, state: 'INACTIVE', safe_to_spend: '0.00', message: `This account is ${a.status.toLowerCase()}, so it cannot qualify for Zakat.` }); continue; }
    if (a.eligible_now) {
      out.push({ ...base, state: 'PROTECTED', safe_to_spend: (bal - n).toFixed(2), shortfall: '0.00',
        message: 'Your Zakat year is intact. Spending more than the safe amount would restart it.' });
      continue;
    }
    // waiting: the qualifying date is the latest of "account old enough" and "last dip leaves the 354-day window"
    const dates = [a.age_ok_on, dip && dip.clears_on].filter(Boolean).sort();
    const eligibleFrom = dates[dates.length - 1];
    const [[{ days }]] = await pool.execute('SELECT DATEDIFF(?, CURDATE()) AS days', [eligibleFrom]);
    const reasons = [];
    if (bal < n) reasons.push(`Balance is Rs. ${(n - bal).toFixed(2)} below the Nisab.`);
    if (dip) reasons.push('A transaction left the balance under the Nisab within the last lunar year.');
    if (a.age_ok_on > a.today) reasons.push('The account is not yet one lunar year old.');
    out.push({ ...base, state: 'WAITING', safe_to_spend: bal >= n ? (bal - n).toFixed(2) : '0.00', shortfall: bal < n ? (n - bal).toFixed(2) : '0.00',
      eligible_from: eligibleFrom, days_left: Math.max(0, Number(days)), reasons,
      message: bal < n ? 'Top up above the Nisab, then keep the balance there until the date shown.' : 'Keep the balance at or above the Nisab until the date shown.' });
  }
  return { nisab, accounts: out };
}

/* ---------------------------------------------------------------- credit score */
async function creditScore(customerId) {
  const r = await one('SELECT stored_score, live_score, rating FROM vw_credit_rating WHERE customer_id = ?', [customerId]);
  return { stored_score: r.stored_score, live_score: r.live_score, rating: r.rating || ratingBand(r.live_score), min: 300, max: 900 };
}

module.exports = {
  getProfile, updateProfile, listAccounts, recentTransactions, spending, listGoals, createGoal, updateGoal, listCards, listBeneficiaries, addBeneficiary,
  deleteBeneficiary, transfer, listLoans, loanInstallments, applyLoan, payInstallment, zakatOverview, zakatGuardian, calculateZakat, creditScore,
};
