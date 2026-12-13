const { api, as, bearer, pool } = require('./helpers');
afterAll(() => pool.end());

describe('role-based authorization', () => {
  test('customer 1 cannot read customer 2 account statement or transactions (403)', async () => {
    const t = await as.ali();
    expect((await api().get('/api/my/accounts/3/statement').set(bearer(t))).status).toBe(403);
    expect((await api().get('/api/my/accounts/3/transactions').set(bearer(t))).status).toBe(403);
    expect((await api().get('/api/my/accounts/1/statement').set(bearer(t))).status).toBe(200);
  });
  test('customer lists only their own data', async () => {
    const t = await as.ali();
    const acc = await api().get('/api/my/accounts').set(bearer(t));
    expect(acc.body.items.every((a) => [1, 2].includes(a.account_id))).toBe(true);
    const cards = await api().get('/api/my/cards').set(bearer(t));
    expect(cards.body.items.length).toBeGreaterThan(0);
    cards.body.items.forEach((c) => expect(c.card_no_masked).toMatch(/^\*{4} \*{4} \*{4} \d{4}$/));
    expect(JSON.stringify(cards.body)).not.toMatch(/\b\d{16}\b/);
    const sp = await api().get('/api/my/spending').set(bearer(t));
    expect(sp.body.items.length).toBeGreaterThan(0);
    const sv = await api().get('/api/my/savings').set(bearer(t));
    sv.body.items.forEach((g) => expect([1, 2]).toContain(g.account_id));
  });
  test("customer cannot use someone else's account for transfer, loan, savings or installment", async () => {
    const t = await as.ali();
    const tr = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 3, to_account_no: 'PK36SBNK0101000000000001', amount: 10 });
    expect(tr.status).toBe(403);
    const ln = await api().post('/api/my/loans/apply').set(bearer(t)).send({ account_id: 3, loan_type: 'PERSONAL', principal: 1000, tenure_months: 6 });
    expect(ln.status).toBe(403);
    expect((await api().post('/api/my/savings').set(bearer(t)).send({ account_id: 3, goal_name: 'Steal', target_amount: 100 })).status).toBe(403);
    expect((await api().get('/api/my/loans/2/installments').set(bearer(t))).status).toBe(403); // loan 2 is customer 2's
    expect((await api().post('/api/my/loans/2/installments/9/pay').set(bearer(t)).send({ account_id: 1 })).status).toBe(403);
    expect((await api().post('/api/my/zakat/3/calculate').set(bearer(t))).status).toBe(403);
    expect((await api().put('/api/my/savings/2').set(bearer(t)).send({ goal_name: 'x1' })).status).toBe(403);
  });
  test('teller: counter yes, admin-only no', async () => {
    const t = await as.teller();
    expect((await api().get('/api/customers?search=ali').set(bearer(t))).status).toBe(200);
    expect((await api().get('/api/admin/audit-log').set(bearer(t))).status).toBe(403);
    expect((await api().post('/api/admin/zakat/run').set(bearer(t))).status).toBe(403);
    expect((await api().patch('/api/admin/fraud-alerts/1').set(bearer(t)).send({ status: 'REVIEWED' })).status).toBe(403);
    expect((await api().get('/api/admin/loans').set(bearer(t))).status).toBe(403);
    expect((await api().get('/api/my/accounts').set(bearer(t))).status).toBe(403);
  });
  test('customer cannot reach staff or admin routes', async () => {
    const t = await as.ali();
    for (const url of ['/api/customers', '/api/admin/dashboard', '/api/admin/users', '/api/accounts/3/statement']) {
      expect((await api().get(url).set(bearer(t))).status).toBe(403);
    }
    expect((await api().post('/api/transactions').set(bearer(t)).send({ account_id: 1, type: 'DEPOSIT', amount: 5 })).status).toBe(403);
  });
  test('admin can reach everything; CNIC masked in lists, full in staff detail', async () => {
    const t = await as.admin();
    expect((await api().get('/api/admin/dashboard').set(bearer(t))).status).toBe(200);
    expect((await api().get('/api/admin/audit-log?pageSize=5').set(bearer(t))).status).toBe(200);
    const list = await api().get('/api/customers?search=Ali Raza').set(bearer(t));
    expect(list.body.items[0].cnic).toBe('35202-*******-1');
    const det = await api().get('/api/customers/1').set(bearer(t));
    expect(det.body.customer.cnic).toBe('35202-1845673-1');
  });
  test('unauthenticated requests are 401', async () => {
    for (const url of ['/api/my/accounts', '/api/customers', '/api/admin/dashboard', '/api/meta/branches']) {
      expect((await api().get(url)).status).toBe(401);
    }
  });
});
