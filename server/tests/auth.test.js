const { api, as, bearer, pool, login } = require('./helpers');
afterAll(() => pool.end());

describe('authentication', () => {
  test('valid login returns token, role and profile', async () => {
    const r = await api().post('/api/auth/login').send({ username: 'ali', password: 'Customer@123' });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
    expect(r.body.user).toMatchObject({ role: 'CUSTOMER', customerId: 1 });
    expect(r.body.user.profile.cnic).toBe('35202-*******-1'); // masked like Q20
    expect(JSON.stringify(r.body)).not.toMatch(/password_hash|\$2[aby]\$/);
  });
  test('wrong password -> 401, unknown user -> 401 (same message)', async () => {
    const a = await api().post('/api/auth/login').send({ username: 'ali', password: 'nope-nope' });
    const b = await api().post('/api/auth/login').send({ username: 'ghost', password: 'nope-nope' });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  test('missing fields -> 400 with a clear message', async () => {
    const r = await api().post('/api/auth/login').send({ username: '' });
    expect(r.status).toBe(400);
    expect(r.body.error.fields).toBeDefined();
  });
  test('GET /auth/me needs a token', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set('Authorization', 'Bearer garbage')).status).toBe(401);
    const r = await api().get('/api/auth/me').set(bearer(await as.admin()));
    expect(r.body.user).toMatchObject({ username: 'admin', role: 'ADMIN' });
  });
  test('passwords are stored as bcrypt hashes', async () => {
    const [[u]] = await pool.execute("SELECT password_hash FROM App_User WHERE username = 'ali'");
    expect(u.password_hash).toMatch(/^\$2[aby]\$/);
  });
  test('a disabled user loses access immediately', async () => {
    const admin = await as.admin();
    const list = await api().get('/api/admin/users').set(bearer(admin));
    const target = list.body.items.find((u) => u.username === 'kashif');
    const t = await login('kashif', 'Customer@123');
    expect((await api().get('/api/my/accounts').set(bearer(t))).status).toBe(200);
    await api().patch(`/api/admin/users/${target.user_id}`).set(bearer(admin)).send({ is_active: false });
    expect((await api().get('/api/my/accounts').set(bearer(t))).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ username: 'kashif', password: 'Customer@123' })).status).toBe(403);
    await api().patch(`/api/admin/users/${target.user_id}`).set(bearer(admin)).send({ is_active: true });
  });
});
