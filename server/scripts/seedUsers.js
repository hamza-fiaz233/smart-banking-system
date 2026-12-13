/* Creates demo logins with bcrypt-hashed passwords (idempotent: re-running resets the demo passwords). */
const bcrypt = require('bcryptjs');
const { env } = require('../src/config/env');
const { pool, verifyDatabase } = require('../src/config/db');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FIXED = [
  { username: 'admin', password: 'Admin@123', role: 'ADMIN', emp_id: 1 },
  { username: 'teller', password: 'Teller@123', role: 'TELLER', emp_id: 3 },
];

async function main() {
  const waitForDb = process.argv.includes('--wait');
  for (let i = 0; ; i++) {
    try { await verifyDatabase(); break; }
    catch (err) {
      if (!waitForDb || i >= 30) { console.error('\n[seed:users] ' + err.message + '\n'); process.exit(1); }
      if (i === 0) console.log('[seed:users] waiting for MySQL to become ready (up to 60s)...');
      await wait(2000);
    }
  }
  const [customers] = await pool.query('SELECT customer_id, full_name FROM Customer ORDER BY customer_id');
  const used = new Set(FIXED.map((f) => f.username));
  const rows = [...FIXED];
  for (const c of customers) {
    let u = c.full_name.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (used.has(u)) u = `${u}${c.customer_id}`;
    used.add(u);
    rows.push({ username: u, password: 'Customer@123', role: 'CUSTOMER', customer_id: c.customer_id });
  }
  for (const r of rows) {
    const hash = await bcrypt.hash(r.password, 10);
    await pool.execute(
      `INSERT INTO App_User (username, password_hash, role, customer_id, emp_id) VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), is_active = 1`,
      [r.username, hash, r.role, r.customer_id ?? null, r.emp_id ?? null]);
  }
  console.log(`[seed:users] ${rows.length} demo users ready on database "${env.db.database}":`);
  console.log('  ' + rows.map((r) => r.username).join(', '));
  await pool.end();
}
main().catch((e) => { console.error('[seed:users] failed:', e.message); process.exit(1); });
