/* End-to-end business scenarios against the real MySQL database (run on a freshly loaded smartbank.sql). */
const { api, as, bearer, balance, pool } = require('./helpers');
const cents = (v) => Math.round(Number(v) * 100);
afterAll(() => pool.end());

describe('counter operations (sp_post_transaction)', () => {
  test('withdrawal larger than the balance is rejected and the balance is unchanged', async () => {
    const t = await as.teller(); const before = await balance(2);
    const r = await api().post('/api/transactions').set(bearer(t)).send({ account_id: 2, type: 'WITHDRAWAL', amount: '5000000' });
    expect(r.status).toBe(400); expect(r.body.success).toBe(false);
    expect(r.body.message).toMatch(/Insufficient balance/);
    expect(await balance(2)).toBe(before);
  });
  test('deposit and withdrawal succeed and move the balance', async () => {
    const t = await as.teller(); const before = await balance(2);
    const d = await api().post('/api/transactions').set(bearer(t)).send({ account_id: 2, type: 'DEPOSIT', amount: 2500 });
    expect(d.status).toBe(200); expect(d.body.success).toBe(true);
    expect(cents(d.body.balance)).toBe(cents(before) + 250000);
    const w = await api().post('/api/transactions').set(bearer(t)).send({ account_id: 2, type: 'WITHDRAWAL', amount: 500 });
    expect(w.body.success).toBe(true);
  });
  test('frozen account blocks counter transactions with the trigger message', async () => {
    const r = await api().post('/api/transactions').set(bearer(await as.teller())).send({ account_id: 19, type: 'DEPOSIT', amount: 100 });
    expect(r.status).toBe(400); expect(r.body.message).toMatch(/frozen or closed/i);
  });
  test('Rs. 1,240 payment is rounded up: Rs. 60 goes to the Umrah Fund', async () => {
    const t = await as.teller();
    const [[g0]] = await pool.execute('SELECT saved_amount FROM Savings_Goal WHERE goal_id = 1');
    const b0 = await balance(1);
    const r = await api().post('/api/transactions').set(bearer(t)).send({ account_id: 1, type: 'PAYMENT', amount: 1240, description: 'Grocery (round-up test)' });
    expect(r.body.success).toBe(true);
    const [[g1]] = await pool.execute('SELECT saved_amount FROM Savings_Goal WHERE goal_id = 1');
    expect(cents(g1.saved_amount) - cents(g0.saved_amount)).toBe(6000);
    expect(cents(b0) - cents(await balance(1))).toBe(130000);
  });
  test('a large payment raises a HIGH_AMOUNT fraud alert; only admin can review it', async () => {
    const t = await as.teller(); const admin = await as.admin();
    const r = await api().post('/api/transactions').set(bearer(t)).send({ account_id: 1, type: 'PAYMENT', amount: 400000, description: 'Jewellery (fraud test)' });
    expect(r.body.success).toBe(true);
    const q = await api().get('/api/admin/fraud-alerts?status=OPEN').set(bearer(admin));
    const alert = q.body.items.find((a) => a.alert_type === 'HIGH_AMOUNT' && Number(a.amount) === 400000);
    expect(alert).toBeTruthy(); expect(alert.severity).toBe('HIGH');
    expect((await api().patch(`/api/admin/fraud-alerts/${alert.alert_id}`).set(bearer(t)).send({ status: 'REVIEWED' })).status).toBe(403);
    expect((await api().patch(`/api/admin/fraud-alerts/${alert.alert_id}`).set(bearer(admin)).send({ status: 'OPEN' })).status).toBe(400);
    const ok = await api().patch(`/api/admin/fraud-alerts/${alert.alert_id}`).set(bearer(admin)).send({ status: 'FALSE_POSITIVE' });
    expect(ok.status).toBe(200);
    const after = await api().get('/api/admin/fraud-alerts?status=OPEN').set(bearer(admin));
    expect(after.body.items.find((a) => a.alert_id === alert.alert_id)).toBeUndefined();
  });
});

describe('loans', () => {
  test('approval: customer 1 gets an approved decision, loan, schedule and disbursement', async () => {
    const t = await as.ali(); const b0 = await balance(1);
    const r = await api().post('/api/my/loans/apply').set(bearer(t)).send({ account_id: 1, loan_type: 'PERSONAL', principal: 100000, tenure_months: 12 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ success: true, approved: true, status: 'APPROVED' });
    expect(r.body.decision).toMatch(/^APPROVED: Loan #\d+/);
    expect(cents(await balance(1)) - cents(b0)).toBe(10000000);
    const sched = await api().get(`/api/my/loans/${r.body.loan_id}/installments`).set(bearer(t));
    expect(sched.body.installments).toHaveLength(12);
  });
  test('rejection is a normal 200 business outcome (missed installments) and the decision is shown', async () => {
    const r = await api().post('/api/my/loans/apply').set(bearer(await as.bilal())).send({ account_id: 10, loan_type: 'PERSONAL', principal: 50000, tenure_months: 6 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ success: false, approved: false, status: 'REJECTED' });
    expect(r.body.message).toMatch(/missed installment/);
  });
  test('rejection for exceeding the score-based limit', async () => {
    const r = await api().post('/api/my/loans/apply').set(bearer(await as.ali())).send({ account_id: 1, loan_type: 'AUTO', principal: 900000000, tenure_months: 36 });
    expect(r.status).toBe(200); expect(r.body.status).toBe('REJECTED'); expect(r.body.message).toMatch(/exceeds the limit/);
  });
  test('loan validation (tenure, amount)', async () => {
    const t = await as.ali();
    const post = (b) => api().post('/api/my/loans/apply').set(bearer(t)).send({ account_id: 1, loan_type: 'PERSONAL', principal: 1000, tenure_months: 12, ...b });
    expect((await post({ tenure_months: 2 })).status).toBe(400);
    expect((await post({ principal: 0 })).status).toBe(400);
    expect((await post({ loan_type: 'YACHT' })).status).toBe(400);
  });
  test('paying an installment debits the account and reduces Loan.outstanding_amount (one transaction)', async () => {
    const t = await as.ayesha();
    const before = (await api().get('/api/my/loans').set(bearer(t))).body.items.find((l) => l.loan_id === 2);
    const b3 = await balance(3);
    const wrong = await api().post('/api/my/loans/2/installments/10/pay').set(bearer(t)).send({ account_id: 3 });
    expect(wrong.status).toBe(400); expect(wrong.body.error.message).toMatch(/oldest unpaid/);
    const r = await api().post('/api/my/loans/2/installments/9/pay').set(bearer(t)).send({ account_id: 3 });
    expect(r.status).toBe(200); expect(r.body.success).toBe(true);
    expect(cents(b3) - cents(await balance(3))).toBe(8642319); // LOAN_PAYMENT never triggers a round-up, so the debit is exactly the EMI
    expect(cents(before.outstanding_amount) - cents(r.body.outstanding_amount)).toBe(8642319);
    expect(['PAID', 'LATE']).toContain(r.body.installment.status);
    const again = await api().post('/api/my/loans/2/installments/9/pay').set(bearer(t)).send({ account_id: 3 });
    expect(again.status).toBe(400);
  });
  test('failed installment payment (insufficient funds) rolls back BOTH steps', async () => {
    const teller = await as.teller(); const t = await as.bilal();
    await api().post('/api/transactions').set(bearer(teller)).send({ account_id: 10, type: 'WITHDRAWAL', amount: 99000 });
    const bal = await balance(10);
    const [[o0]] = await pool.execute('SELECT outstanding_amount FROM Loan WHERE loan_id = 7');
    const r = await api().post('/api/my/loans/7/installments/2/pay').set(bearer(t)).send({ account_id: 10 });
    expect(r.status).toBe(400); expect(r.body.error.message).toMatch(/Insufficient balance/);
    expect(await balance(10)).toBe(bal);
    const [[o1]] = await pool.execute('SELECT outstanding_amount FROM Loan WHERE loan_id = 7');
    expect(o1.outstanding_amount).toBe(o0.outstanding_amount);
    const [[i]] = await pool.execute('SELECT paid_on, status FROM Loan_Installment WHERE loan_id = 7 AND installment_no = 2');
    expect(i.paid_on).toBeNull(); expect(i.status).toBe('MISSED');
  });
});

describe('zakat', () => {
  beforeAll(async () => { // the script's own demo section already recorded this year's Zakat; clear it for a clean run
    await pool.execute('DELETE FROM Zakat_Record WHERE zakat_year = YEAR(CURDATE())');
    await pool.execute('UPDATE Account SET last_zakat_date = NULL');
  });
  test('overview shows Nisab from fn_nisab() and explains ineligible accounts', async () => {
    const r = await api().get('/api/my/zakat').set(bearer(await as.ayesha()));
    expect(r.body.nisab).toBe('450000.00');
    const a20 = r.body.accounts.find((a) => a.account_id === 20);
    expect(a20.eligible).toBe(false);
    expect(a20.reasons.join(' ')).toMatch(/days old/);
    expect(r.body.history.length).toBeGreaterThan(0);
  });
  test('account 1: success, then "already recorded"', async () => {
    const t = await as.ali();
    const a = await api().post('/api/my/zakat/1/calculate').set(bearer(t));
    expect(a.status).toBe(200); expect(a.body).toMatchObject({ success: true, status: 'SUCCESS' });
    const b = await api().post('/api/my/zakat/1/calculate').set(bearer(t));
    expect(b.body).toMatchObject({ success: false, status: 'ALREADY_RECORDED' });
  });
  test('account 20 is NOT ELIGIBLE and says why', async () => {
    const r = await api().post('/api/my/zakat/20/calculate').set(bearer(await as.ayesha()));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ success: false, status: 'NOT_ELIGIBLE' });
    expect(r.body.reasons.join(' ')).toMatch(/days old/);
  });
  test('admin zakat run creates records for the remaining eligible accounts', async () => {
    const r = await api().post('/api/admin/zakat/run').set(bearer(await as.admin()));
    expect(r.status).toBe(200); expect(typeof r.body.recorded).toBe('number'); expect(r.body.recorded).toBeGreaterThan(0);
  });
});

describe('audit log, statements, registration', () => {
  test('profile change -> Audit_Log UPDATE row (paginated, filterable)', async () => {
    const phone = '0300-5550001';
    const p = await api().patch('/api/my/profile').set(bearer(await as.ali())).send({ phone });
    expect(p.status).toBe(200);
    const r = await api().get('/api/admin/audit-log?table=Customer&page=1&pageSize=5').set(bearer(await as.admin()));
    expect(r.body.page).toBe(1); expect(r.body.total).toBeGreaterThan(0);
    const row = r.body.items.find((x) => x.record_id === 1 && x.action_type === 'UPDATE');
    expect(row.new_value).toContain(`phone=${phone}`);
    const bad = await api().patch('/api/my/profile').set(bearer(await as.ali())).send({ phone: '12345' });
    expect(bad.status).toBe(400);
  });
  test('monthly statement returns header, transactions and summary (3 result sets)', async () => {
    const now = new Date();
    const r = await api().get(`/api/my/accounts/1/statement?year=${now.getFullYear()}&month=${now.getMonth() + 1}`).set(bearer(await as.ali()));
    expect(r.status).toBe(200);
    expect(r.body.header.account_no).toBe('PK36SBNK0101000000000001');
    expect(Array.isArray(r.body.transactions)).toBe(true);
    expect(r.body.summary).toHaveProperty('total_credits');
    expect((await api().get('/api/my/accounts/1/statement?month=13').set(bearer(await as.ali()))).status).toBe(400);
  });
  test('paginated transactions', async () => {
    const r = await api().get('/api/my/accounts/1/transactions?page=2&pageSize=5').set(bearer(await as.ali()));
    expect(r.body.items.length).toBeLessThanOrEqual(5); expect(r.body.page).toBe(2); expect(r.body.pages).toBeGreaterThan(1);
  });
  test('register customer + first account in one go; account number format; validation; duplicates', async () => {
    const t = await as.teller();
    const body = { full_name: 'Nida Test', cnic: '35202-9999999-9', dob: '1999-05-05', gender: 'F', phone: '0300-1234567', email: 'nida.test@example.com',
      city: 'Lahore', address: 'House 1, Test Road', occupation: 'Tester', monthly_income: 80000, account_type_id: 1, initial_deposit: 5000 };
    const r = await api().post('/api/customers').set(bearer(t)).send(body);
    expect(r.status).toBe(201);
    expect(r.body.account.account_no).toMatch(/^PK36SBNK0101\d{12}$/); expect(r.body.account.account_no).toHaveLength(24);
    expect(r.body.initial_deposit.success).toBe(true);
    const [[c]] = await pool.execute('SELECT credit_score FROM Customer WHERE customer_id = ?', [r.body.customer_id]);
    expect(c.credit_score).toBe(500);
    expect(cents(await balance(r.body.account.account_id))).toBe(500000);
    expect((await api().post('/api/customers').set(bearer(t)).send(body)).status).toBe(409);
    const bad = (o) => api().post('/api/customers').set(bearer(t)).send({ ...body, ...o });
    expect((await bad({ cnic: '3520-1234567-1' })).status).toBe(400);
    expect((await bad({ phone: '0400-1234567' })).status).toBe(400);
    expect((await bad({ dob: '2010-01-01' })).status).toBe(400);
    const second = await api().post('/api/accounts').set(bearer(t)).send({ customer_id: r.body.customer_id, type_id: 3 });
    expect(second.body.account_no).toMatch(/^PK36SBNK0103\d{12}$/);
    expect(Number(second.body.account_no.slice(-12))).toBe(second.body.account_id);
  });
  test('admin can create a login; duplicate username is 409; DB CHECK blocks mismatched role links', async () => {
    const admin = await as.admin();
    const u = await api().post('/api/admin/users').set(bearer(admin)).send({ username: 'tester1', password: 'Passw0rd!x', role: 'CUSTOMER', customer_id: 11 });
    expect(u.status).toBe(409); // customer 11 already has a seeded login -> UNIQUE violation surfaced as 409
    const ok = await api().post('/api/admin/users').set(bearer(admin)).send({ username: 'newteller', password: 'Passw0rd!x', role: 'TELLER', emp_id: 5 });
    expect(ok.status).toBe(201);
    expect((await api().post('/api/auth/login').send({ username: 'newteller', password: 'Passw0rd!x' })).status).toBe(200);
    expect((await api().post('/api/admin/users').set(bearer(admin)).send({ username: 'bad1', password: 'Passw0rd!x', role: 'ADMIN', customer_id: 1 })).status).toBe(400);
  });
  test('credit score, meta and dashboard endpoints respond', async () => {
    const t = await as.ali(); const admin = await as.admin();
    const cs = await api().get('/api/my/credit-score').set(bearer(t));
    expect(cs.body.live_score).toBeGreaterThanOrEqual(300);
    for (const u of ['categories', 'account-types', 'branches', 'loan-types']) expect((await api().get(`/api/meta/${u}`).set(bearer(t))).body.items.length).toBeGreaterThan(0);
    const d = await api().get('/api/admin/dashboard').set(bearer(admin));
    expect(d.body.branches.length).toBe(6); expect(d.body.totals).toHaveProperty('open_alerts');
    expect((await api().get('/api/admin/credit-ratings').set(bearer(admin))).body.items.length).toBeGreaterThanOrEqual(15);
    const lp = await api().get('/api/admin/loans').set(bearer(admin));
    expect((await api().get(`/api/admin/loans/${lp.body.items[0].loan_id}`).set(bearer(admin))).body.installments).toBeDefined();
  });
});
