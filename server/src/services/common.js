const { pool, withConnection } = require('../config/db');
const { forbidden, notFound, badRequest } = require('../utils/errors');

/** Customer must own the account. Missing and foreign accounts both answer 403 (no ID enumeration). */
async function assertAccountOwner(accountId, customerId, db = pool) {
  const [rows] = await db.execute(
    `SELECT a.account_id, a.account_no, a.customer_id, a.status, a.balance, a.branch_id
       FROM Account a WHERE a.account_id = ? AND a.customer_id = ?`, [accountId, customerId]);
  if (!rows[0]) throw forbidden('This account does not belong to you');
  return rows[0];
}

async function assertLoanOwner(loanId, customerId, db = pool) {
  const [rows] = await db.execute('SELECT * FROM Loan WHERE loan_id = ? AND customer_id = ?', [loanId, customerId]);
  if (!rows[0]) throw forbidden('This loan does not belong to you');
  return rows[0];
}

/** sp_monthly_statement returns 3 result sets: [header, transactions, summary] (+ the OK packet) */
async function monthlyStatement(accountId, year, month) {
  const now = new Date();
  const y = year ?? now.getFullYear();
  const m = month ?? now.getMonth() + 1;
  if (!Number.isInteger(y) || y < 2000 || y > 2100) throw badRequest('Year must be between 2000 and 2100');
  if (!Number.isInteger(m) || m < 1 || m > 12) throw badRequest('Month must be between 1 and 12');
  return withConnection(async (conn) => {
    const [sets] = await conn.query('CALL sp_monthly_statement(?, ?, ?)', [accountId, y, m]);
    const [header, transactions, summary] = sets;
    if (!header || !header[0]) throw notFound('Account not found');
    return { year: y, month: m, header: header[0], transactions, summary: summary[0] };
  });
}

/** Paginated transactions for ONE account (caller has already authorised the account). */
async function accountTransactions(accountId, page, pageSize) {
  const offset = (page - 1) * pageSize;
  const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM Transactions WHERE account_id = ?', [accountId]);
  const [rows] = await pool.query(
    `SELECT t.txn_id, t.txn_type, t.amount, t.balance_after, t.txn_date, t.city, t.channel, t.description,
            tc.category_name, t.counterparty_account_id
       FROM Transactions t JOIN Transaction_Category tc ON tc.category_id = t.category_id
      WHERE t.account_id = ? ORDER BY t.txn_date DESC, t.txn_id DESC LIMIT ? OFFSET ?`, [accountId, pageSize, offset]);
  return { items: rows, page, pageSize, total: Number(total), pages: Math.max(1, Math.ceil(total / pageSize)) };
}

module.exports = { assertAccountOwner, assertLoanOwner, monthlyStatement, accountTransactions };
