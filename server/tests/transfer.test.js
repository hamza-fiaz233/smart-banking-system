const { api, as, bearer, balance, pool } = require('./helpers');
afterAll(() => pool.end());
const dec = (v) => Math.round(Number(v) * 100);

describe('POST /api/my/transfer', () => {
  test('successful transfer moves money on both sides', async () => {
    const t = await as.ali();
    const [b1, b6] = [await balance(1), await balance(6)];
    const r = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 1, to_account_no: 'PK36SBNK0102000000000006', amount: '1000.50' });
    expect(r.status).toBe(200);
    expect(r.body.success).toBe(true);
    expect(dec(await balance(1))).toBe(dec(b1) - 100050);
    expect(dec(await balance(6))).toBe(dec(b6) + 100050);
  });
  test('transfer to a saved SmartBank beneficiary works; external-bank beneficiary is refused', async () => {
    const t = await as.ali();
    const bens = (await api().get('/api/my/beneficiaries').set(bearer(t))).body.items;
    const sb = bens.find((b) => b.is_smartbank); const ext = bens.find((b) => !b.is_smartbank);
    expect((await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 2, beneficiary_id: sb.beneficiary_id, amount: 100 })).status).toBe(200);
    const bad = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 2, beneficiary_id: ext.beneficiary_id, amount: 100 });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toMatch(/not a SmartBank account/);
  });
  test("someone else's beneficiary id is refused (403)", async () => {
    const t = await as.ali();
    const r = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 1, beneficiary_id: 3, amount: 100 });
    expect(r.status).toBe(403);
  });
  test('transfer to FROZEN account 19 fails with the trigger message and BOTH balances are unchanged', async () => {
    const t = await as.ali();
    const [b1, b19] = [await balance(1), await balance(19)];
    const r = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 1, to_account_no: 'PK36SBNK0302000000000019', amount: 5000 });
    expect(r.status).toBe(400);
    expect(r.body.success).toBe(false);
    expect(r.body.message).toMatch(/frozen or closed/i);
    expect(await balance(1)).toBe(b1);
    expect(await balance(19)).toBe(b19);
  });
  test('insufficient balance is rejected and nothing moves', async () => {
    const t = await as.ali();
    const [b2, b6] = [await balance(2), await balance(6)];
    const r = await api().post('/api/my/transfer').set(bearer(t)).send({ from_account_id: 2, to_account_no: 'PK36SBNK0102000000000006', amount: '99999999' });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/Insufficient balance/);
    expect(await balance(2)).toBe(b2); expect(await balance(6)).toBe(b6);
  });
  test('validation: amount, same account, missing destination', async () => {
    const t = await as.ali();
    const post = (b) => api().post('/api/my/transfer').set(bearer(t)).send(b);
    expect((await post({ from_account_id: 1, to_account_no: 'PK36SBNK0102000000000006', amount: 0 })).status).toBe(400);
    expect((await post({ from_account_id: 1, to_account_no: 'PK36SBNK0102000000000006', amount: -5 })).status).toBe(400);
    expect((await post({ from_account_id: 1, to_account_no: 'PK36SBNK0102000000000006', amount: '1.234' })).status).toBe(400);
    expect((await post({ from_account_id: 1, amount: 10 })).status).toBe(400);
    const same = await post({ from_account_id: 1, to_account_no: 'PK36SBNK0101000000000001', amount: 10 });
    expect(same.status).toBe(400); expect(same.body.message).toMatch(/must differ/);
  });
});
