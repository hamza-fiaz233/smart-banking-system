const { api, as, bearer, pool } = require('./helpers');
afterAll(() => pool.end());

describe('notifications', () => {
  test('requires login', async () => { expect((await api().get('/api/notifications')).status).toBe(401); });

  test('a deposit made by the teller shows up for the customer as "Money received"', async () => {
    const t = await as.ali();
    const before = (await api().get('/api/notifications').set(bearer(t))).body.items.map((n) => n.id);
    const d = await api().post('/api/transactions').set(bearer(await as.teller())).send({ account_id: 2, type: 'DEPOSIT', amount: '777.77' });
    expect(d.body.success).toBe(true);
    const after = (await api().get('/api/notifications').set(bearer(t))).body.items;
    const fresh = after.filter((n) => !before.includes(n.id));
    const n = fresh.find((x) => x.message.includes('Rs. 777.77'));
    expect(n).toMatchObject({ type: 'transaction', tone: 'success', title: 'Money received', link: '/accounts' });
    expect(n.message).toContain('…000002');           // only the tail of the account number
    expect(n.message).not.toMatch(/PK36SBNK/);
    // a deposit landing on an account that is already below the Nisab must not be reported as a Zakat restart
    expect(fresh.some((x) => x.type === 'zakat')).toBe(false);
  });

  test("customers only get their own notifications (ids never overlap) and flagged activity is included", async () => {
    const ali = (await api().get('/api/notifications').set(bearer(await as.ali()))).body.items;
    const ayesha = (await api().get('/api/notifications').set(bearer(await as.ayesha()))).body.items;
    const ids = new Set(ali.map((n) => n.id));
    expect(ayesha.some((n) => ids.has(n.id))).toBe(false);
    expect(ali.some((n) => n.type === 'security' && ['danger', 'warn'].includes(n.tone))).toBe(true);
    for (const n of [...ali, ...ayesha]) expect(['success', 'info', 'warn', 'danger']).toContain(n.tone);
  });

  test('loan decisions and due installments are reported', async () => {
    const bilal = (await api().get('/api/notifications').set(bearer(await as.bilal()))).body.items;
    expect(bilal.some((n) => n.id.startsWith('loan-'))).toBe(true);
    const all = [];
    for (const u of ['ali', 'ayesha', 'bilal']) all.push(...(await api().get('/api/notifications').set(bearer(await as[u]()))).body.items);
    expect(all.some((n) => n.id.startsWith('inst-'))).toBe(true);
  });

  test('admin sees open fraud alerts; teller gets an empty list', async () => {
    const a = (await api().get('/api/notifications').set(bearer(await as.admin()))).body.items;
    expect(a.some((n) => n.id.startsWith('fraud-') && n.link === '/admin/fraud')).toBe(true);
    const t = await api().get('/api/notifications').set(bearer(await as.teller()));
    expect(t.status).toBe(200); expect(t.body.items).toEqual([]);
  });
});
