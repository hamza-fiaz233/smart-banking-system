const { api, as, bearer, pool, login } = require('./helpers');
const cents = (v) => Math.round(Number(v) * 100);
afterAll(() => pool.end());

describe('Zakat Guardian', () => {
  test('guardian verdict matches the database rule fn_zakat_eligible for every account of two customers', async () => {
    for (const who of ['ali', 'ayesha']) {
      const t = await as[who]();
      const g = await api().get('/api/my/zakat/guardian').set(bearer(t));
      expect(g.status).toBe(200);
      expect(g.body.nisab).toBe('450000.00');
      for (const a of g.body.accounts) {
        const [[r]] = await pool.execute('SELECT fn_zakat_eligible(?) AS e', [a.account_id]);
        expect(a.state === 'PROTECTED').toBe(r.e === 1);
        if (a.state === 'PROTECTED') expect(cents(a.safe_to_spend)).toBe(cents(a.balance) - 45000000);
        if (a.state === 'WAITING') { expect(a.eligible_from).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(a.days_left).toBeGreaterThanOrEqual(0); }
      }
    }
  });
  test('spending more than the safe amount really does break eligibility (and spending less does not)', async () => {
    // account 9 is used by no other test, because a dip cannot be undone (that is the whole point of the feature)
    const [[o]] = await pool.execute('SELECT u.username FROM Account a JOIN App_User u ON u.customer_id = a.customer_id WHERE a.account_id = 9');
    const t = await login(o.username, 'Customer@123'); const teller = await as.teller();
    const get = async () => (await api().get('/api/my/zakat/guardian').set(bearer(t))).body.accounts.find((a) => a.account_id === 9);
    const g1 = await get();
    expect(g1.state).toBe('PROTECTED');
    const small = await api().post('/api/transactions').set(bearer(teller)).send({ account_id: 9, type: 'WITHDRAWAL', amount: Math.max(1, Math.floor(Number(g1.safe_to_spend) / 2)) });
    expect(small.body.success).toBe(true);
    const g2 = await get();
    expect(g2.state).toBe('PROTECTED');
    await api().post('/api/transactions').set(bearer(teller)).send({ account_id: 9, type: 'WITHDRAWAL', amount: Number(g2.safe_to_spend) + 1000 });
    const g3 = await get();
    expect(g3.state).toBe('WAITING');
    expect(g3.last_dip.txn_type).toBe('WITHDRAWAL');
    expect(g3.cause.txn_type).toBe('WITHDRAWAL');            // the withdrawal really did cross the Nisab
    expect(Number(g3.cause.balance_after) + Number(g3.cause.amount)).toBeGreaterThanOrEqual(45000000 / 100);
    expect(g3.days_left).toBeGreaterThan(300);
    const [[r]] = await pool.execute('SELECT fn_zakat_eligible(9) AS e'); expect(r.e).toBe(0);
    // topping up does NOT bring eligibility back: the dip stays in the 354-day window
    await api().post('/api/transactions').set(bearer(teller)).send({ account_id: 9, type: 'DEPOSIT', amount: 5000000 });
    const g4 = await get();
    expect(g4.state).toBe('WAITING'); expect(g4.shortfall).toBe('0.00');
    expect(g4.cause.txn_id).toBe(g3.cause.txn_id);           // a later deposit never becomes the "cause"
  });
  test("one customer cannot see another's guardian data; staff cannot call it", async () => {
    const g = await api().get('/api/my/zakat/guardian').set(bearer(await as.ayesha()));
    expect(g.body.accounts.every((a) => [3, 20].includes(a.account_id))).toBe(true);
    expect((await api().get('/api/my/zakat/guardian').set(bearer(await as.teller()))).status).toBe(403);
  });
});
