const mysql = require('mysql2/promise');
const { env } = require('./env');

/**
 * One shared pool.
 *  - dateStrings:true      -> DATE/DATETIME/TIMESTAMP come back as plain strings (no JS Date / timezone shifts)
 *  - decimalNumbers:false  -> DECIMAL stays an exact string ("1071750.00"); the API sends money as strings and
 *                             only the UI converts to Number for display, so no float rounding is ever stored.
 *  - supportBigNumbers + bigNumberStrings -> BIGINT (txn_id, log_id) are strings, never silently rounded.
 */
const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  decimalNumbers: false,
  supportBigNumbers: true,
  bigNumberStrings: true,
  charset: 'utf8mb4',
});

const REQUIRED_ROUTINES = [
  ['PROCEDURE', 'sp_post_transaction'], ['PROCEDURE', 'sp_fund_transfer'], ['PROCEDURE', 'sp_loan_approval'],
  ['PROCEDURE', 'sp_calculate_zakat'], ['PROCEDURE', 'sp_zakat_run_all'], ['PROCEDURE', 'sp_monthly_statement'],
  ['FUNCTION', 'fn_nisab'], ['FUNCTION', 'fn_credit_score'], ['FUNCTION', 'fn_zakat_eligible'],
];
const REQUIRED_TABLES = ['App_User', 'Customer', 'Account', 'Transactions', 'Loan', 'Loan_Installment'];

/** Fail fast with a human-readable message. Throws Error with .friendly = true. */
async function verifyDatabase() {
  const fail = (msg) => { const e = new Error(msg); e.friendly = true; throw e; };
  let conn;
  try {
    conn = await pool.getConnection();
  } catch (err) {
    fail(`Cannot connect to MySQL at ${env.db.host}:${env.db.port} as "${env.db.user}" (${err.code || err.message}).\n` +
      `  -> Is MySQL running? (docker compose up -d)\n  -> Are DB_HOST/DB_USER/DB_PASSWORD in server/.env correct?\n` +
      `  -> Did you run database/smartbank.sql and database/smartbank_auth.sql?`);
  }
  try {
    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [env.db.database]);
    if (!n) fail(`Database "${env.db.database}" does not exist. Run database/smartbank.sql first.`);
    const [routines] = await conn.query(
      'SELECT ROUTINE_TYPE AS t, ROUTINE_NAME AS n FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ?', [env.db.database]);
    const have = new Set(routines.map((r) => `${r.t}:${r.n.toLowerCase()}`));
    const missing = REQUIRED_ROUTINES.filter(([t, n]) => !have.has(`${t}:${n}`)).map(([t, n]) => `${t.toLowerCase()} ${n}`);
    if (missing.length) fail(`Required stored routines are missing: ${missing.join(', ')}.\n  -> Load the full database/smartbank.sql script (top to bottom).`);
    const [tables] = await conn.query('SELECT TABLE_NAME AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [env.db.database]);
    const haveT = new Set(tables.map((t) => t.n.toLowerCase()));
    const missingT = REQUIRED_TABLES.filter((t) => !haveT.has(t.toLowerCase()));
    if (missingT.length) fail(`Required tables are missing: ${missingT.join(', ')}.\n  -> Run database/smartbank_auth.sql (creates App_User) after smartbank.sql.`);
  } finally {
    conn.release();
  }
}

/** Run fn(conn) on ONE checked-out connection and always release it. */
async function withConnection(fn) {
  const conn = await pool.getConnection();
  try { return await fn(conn); } finally { conn.release(); }
}

/** Run fn(conn) inside START TRANSACTION ... COMMIT, rolling back on any error. */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* connection already gone */ }
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Call a procedure whose LAST parameter is an OUT VARCHAR/INT.
 * Uses one connection: CALL sp(..., @out); SELECT @out AS result; release.
 * `args` are the IN parameters (bound with placeholders).
 * Returns { result, sets } where sets = result sets the procedure itself returned.
 */
async function callWithOut(conn, procName, args) {
  if (!/^sp_[a-z_]+$/.test(procName)) throw new Error('invalid procedure name'); // identifier whitelist, never user input
  const placeholders = args.map(() => '?').concat('@sb_out').join(', ');
  const [callRes] = await conn.query(`CALL ${procName}(${placeholders})`, args);
  const [[row]] = await conn.query('SELECT @sb_out AS result');
  return { result: row.result, sets: callRes };
}

module.exports = { pool, verifyDatabase, withConnection, withTransaction, callWithOut };
