/* `npm run setup` (after npm install): create .env files, then seed the demo users. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const copyEnv = (dir, tweak) => {
  const dest = path.join(root, dir, '.env');
  if (fs.existsSync(dest)) { console.log(`[setup] ${dir}/.env already exists - left untouched`); return; }
  let txt = fs.readFileSync(path.join(root, dir, '.env.example'), 'utf8');
  if (tweak) txt = tweak(txt);
  fs.writeFileSync(dest, txt);
  console.log(`[setup] created ${dir}/.env`);
};

copyEnv('server', (t) => t.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${crypto.randomBytes(32).toString('hex')}`));
copyEnv('client');

console.log('[setup] seeding demo users (waits up to 60s for MySQL)...');
const r = spawnSync(process.execPath, [path.join(root, 'server', 'scripts', 'seedUsers.js'), '--wait'], { stdio: 'inherit' });
if (r.status !== 0) {
  console.error('\n[setup] Dependencies and .env are ready, but the demo users were NOT seeded.');
  console.error('        Start MySQL and load the SQL files (see README), then run:  npm run seed:users\n');
  process.exit(r.status || 1);
}
console.log('\n[setup] done. Start everything with:  npm run dev   (API :5000, web :5173)\n');
