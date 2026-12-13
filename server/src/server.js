const { env, assertEnv } = require('./config/env');
const { verifyDatabase, pool } = require('./config/db');

(async () => {
  try {
    assertEnv();
    await verifyDatabase();
  } catch (err) {
    console.error('\n[SmartBank API] Cannot start:\n  ' + (err.friendly ? err.message : err.stack || err.message) + '\n');
    process.exit(1);
  }
  const app = require('./app');
  const server = app.listen(env.port, () => console.log(`[SmartBank API] listening on http://localhost:${env.port}  (database "${env.db.database}" OK)`));
  const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
})();
