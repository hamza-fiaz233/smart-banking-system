const bcrypt = require('bcryptjs');
const { pool, withConnection, callWithOut } = require('../config/db');
const { badRequest, notFound } = require('../utils/errors');

async function dashboard() {
  const [branches] = await pool.query('SELECT * FROM vw_branch_performance ORDER BY total_deposits DESC');
  const [[totals]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM Customer) AS customers,
            (SELECT COUNT(*) FROM Account) AS accounts,
            (SELECT COALESCE(SUM(balance),0) FROM Account) AS total_deposits,
            (SELECT COUNT(*) FROM Loan WHERE status = 'ACTIVE') AS active_loans,
            (SELECT COALESCE(SUM(outstanding_amount),0) FROM Loan WHERE status = 'ACTIVE') AS loans_outstanding,
            (SELECT COUNT(*) FROM Fraud_Alert WHERE status = 'OPEN') AS open_alerts,
            (SELECT COUNT(*) FROM Transactions WHERE DATE(txn_date) = CURDATE()) AS txns_today`);
  const [byType] = await pool.query(
    `SELECT t.type_name, t.category, COUNT(*) AS accounts, COALESCE(SUM(a.balance),0) AS total FROM Account a JOIN Account_Type t ON t.type_id = a.type_id GROUP BY t.type_id, t.type_name, t.category ORDER BY total DESC`);
  const [loanStatus] = await pool.query('SELECT status, COUNT(*) AS loans FROM Loan GROUP BY status');
  return { branches, totals, accountsByType: byType, loansByStatus: loanStatus };
}

/* ------------------------------------------------------------ fraud */
async function fraudAlerts(status) {
  if (status === 'OPEN') {
    const [rows] = await pool.query('SELECT * FROM vw_open_fraud_alerts ORDER BY FIELD(severity,"HIGH","MEDIUM","LOW"), alert_time DESC');
    return rows;
  }
  const where = status === 'ALL' ? '' : 'WHERE f.status = ?';
  const [rows] = await pool.query(
    `SELECT f.alert_id, f.alert_type, f.severity, f.status, f.alert_time, c.full_name, a.account_no, t.amount, t.city, t.txn_date, f.details
       FROM Fraud_Alert f JOIN Transactions t ON t.txn_id = f.txn_id JOIN Account a ON a.account_id = t.account_id JOIN Customer c ON c.customer_id = a.customer_id
       ${where} ORDER BY f.alert_time DESC LIMIT 200`, status === 'ALL' ? [] : [status]);
  return rows;
}
async function reviewAlert(id, status) {
  const [r] = await pool.execute('UPDATE Fraud_Alert SET status = ? WHERE alert_id = ?', [status, id]);
  if (!r.affectedRows) throw notFound('Alert not found');
  return { alert_id: id, status };
}

/* ------------------------------------------------------------ loans */
async function loanPortfolio(status) {
  const [rows] = await pool.query(
    `SELECT * FROM vw_loan_portfolio ${status ? 'WHERE status = ?' : ''} ORDER BY loan_id DESC`, status ? [status] : []);
  return rows;
}
async function loanDetail(id) {
  const [[loan]] = await pool.execute(
    `SELECT l.*, c.full_name, c.city, e.full_name AS approved_by_name FROM Loan l JOIN Customer c ON c.customer_id = l.customer_id
       LEFT JOIN Employee e ON e.emp_id = l.approved_by WHERE l.loan_id = ?`, [id]);
  if (!loan) throw notFound('Loan not found');
  const [installments] = await pool.execute(
    'SELECT installment_no, due_date, amount_due, amount_paid, paid_on, status FROM Loan_Installment WHERE loan_id = ? ORDER BY installment_no', [id]);
  return { loan, installments };
}

/* ------------------------------------------------------------ audit log */
async function auditLog({ page, pageSize, table, from, to }) {
  const conds = []; const params = [];
  if (table) { conds.push('table_name = ?'); params.push(table); }
  if (from) { conds.push('changed_at >= ?'); params.push(`${from} 00:00:00`); }
  if (to) { conds.push('changed_at <= ?'); params.push(`${to} 23:59:59`); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM Audit_Log ${where}`, params);
  const [rows] = await pool.query(
    `SELECT log_id, table_name, record_id, action_type, old_value, new_value, changed_by, changed_at FROM Audit_Log ${where}
      ORDER BY log_id DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
  const [tables] = await pool.query('SELECT DISTINCT table_name FROM Audit_Log ORDER BY table_name');
  return { items: rows, page, pageSize, total: Number(total), pages: Math.max(1, Math.ceil(total / pageSize)), tables: tables.map((t) => t.table_name) };
}

/* ------------------------------------------------------------ zakat + ratings */
async function zakatRunAll() {
  return withConnection(async (conn) => {
    const { result } = await callWithOut(conn, 'sp_zakat_run_all', []);
    const recorded = Number(result);
    const [rows] = await conn.query(
      `SELECT z.account_id, a.account_no, c.full_name, z.zakat_year, z.balance_assessed, z.zakat_amount, z.calculated_on, z.status
         FROM Zakat_Record z JOIN Account a ON a.account_id = z.account_id JOIN Customer c ON c.customer_id = a.customer_id
        WHERE z.zakat_year = YEAR(CURDATE()) ORDER BY z.account_id`);
    const [[{ nisab }]] = await conn.query('SELECT fn_nisab() AS nisab');
    return { recorded, nisab, year: new Date().getFullYear(), records: rows };
  });
}
async function creditRatings() {
  const [rows] = await pool.query('SELECT * FROM vw_credit_rating ORDER BY live_score DESC');
  return rows;
}

/* ------------------------------------------------------------ users */
async function listUsers() {
  const [rows] = await pool.query(
    `SELECT u.user_id, u.username, u.role, u.customer_id, u.emp_id, u.is_active, u.created_at,
            COALESCE(c.full_name, e.full_name) AS full_name
       FROM App_User u LEFT JOIN Customer c ON c.customer_id = u.customer_id LEFT JOIN Employee e ON e.emp_id = u.emp_id ORDER BY u.user_id`);
  return rows.map((r) => ({ ...r, is_active: !!r.is_active }));
}
async function createUser(b) {
  if (b.role === 'CUSTOMER' && !b.customer_id) throw badRequest('customer_id is required for a CUSTOMER login');
  if (b.role !== 'CUSTOMER' && !b.emp_id) throw badRequest('emp_id is required for an ADMIN or TELLER login');
  if (b.role === 'CUSTOMER' && b.emp_id) throw badRequest('A CUSTOMER login cannot be linked to an employee');
  if (b.role !== 'CUSTOMER' && b.customer_id) throw badRequest('Staff logins cannot be linked to a customer');
  const hash = await bcrypt.hash(b.password, 10);
  const [r] = await pool.execute(
    'INSERT INTO App_User (username, password_hash, role, customer_id, emp_id) VALUES (?,?,?,?,?)',
    [b.username, hash, b.role, b.role === 'CUSTOMER' ? b.customer_id : null, b.role === 'CUSTOMER' ? null : b.emp_id]);
  return { user_id: r.insertId };
}
async function updateUser(id, b, actingUserId) {
  if (b.is_active === false && id === actingUserId) throw badRequest('You cannot disable your own login');
  const [[u]] = await pool.execute('SELECT user_id FROM App_User WHERE user_id = ?', [id]);
  if (!u) throw notFound('User not found');
  if (b.is_active !== undefined) await pool.execute('UPDATE App_User SET is_active = ? WHERE user_id = ?', [b.is_active ? 1 : 0, id]);
  if (b.password) await pool.execute('UPDATE App_User SET password_hash = ? WHERE user_id = ?', [await bcrypt.hash(b.password, 10), id]);
  return { user_id: id };
}
async function lookups() {
  const [customers] = await pool.query('SELECT customer_id, full_name FROM Customer ORDER BY customer_id');
  const [employees] = await pool.query('SELECT emp_id, full_name, emp_role FROM Employee ORDER BY emp_id');
  return { customers, employees };
}

module.exports = { dashboard, fraudAlerts, reviewAlert, loanPortfolio, loanDetail, auditLog, zakatRunAll, creditRatings, listUsers, createUser, updateUser, lookups };
