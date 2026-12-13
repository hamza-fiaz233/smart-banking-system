const { pool, withConnection, withTransaction, callWithOut } = require('../config/db');
const { badRequest, notFound, forbidden } = require('../utils/errors');
const { classify } = require('../utils/procResult');
const { maskCnic, maskCard } = require('../utils/mask');
const { monthlyStatement, accountTransactions } = require('./common');

const pad = (n, w) => String(n).padStart(w, '0');

async function staffBranch(user) {
  const [[e]] = await pool.execute(
    `SELECT e.emp_id, e.branch_id, b.city, b.branch_name FROM Employee e JOIN Branch b ON b.branch_id = e.branch_id WHERE e.emp_id = ?`, [user.empId]);
  if (!e) throw forbidden('Employee record not found');
  return e;
}

/** Collision-safe account number: PK36SBNK + branch(2) + type(2) + 12-digit sequence (= account_id, as in the seed data).
 *  The row is inserted with a unique placeholder, then renamed from LAST_INSERT_ID(), all in the caller's transaction. */
async function openAccountTx(conn, { customerId, typeId, branchId }) {
  const placeholder = ('TMP' + require('crypto').randomBytes(12).toString('hex')).slice(0, 24);
  const [r] = await conn.execute(
    `INSERT INTO Account (account_no, customer_id, type_id, branch_id, balance, open_date, status) VALUES (?,?,?,?,0,CURDATE(),'ACTIVE')`,
    [placeholder, customerId, typeId, branchId]);
  const id = r.insertId;
  const no = `PK36SBNK${pad(branchId, 2)}${pad(typeId, 2)}${pad(id, 12)}`;
  await conn.execute('UPDATE Account SET account_no = ? WHERE account_id = ?', [no, id]);
  return { account_id: id, account_no: no };
}

async function deposit(conn, accountId, amount, city, description) {
  const [[cat]] = await conn.execute(`SELECT category_id FROM Transaction_Category WHERE category_name = 'Cash Deposit'`);
  const { result } = await callWithOut(conn, 'sp_post_transaction', [accountId, cat.category_id, 'DEPOSIT', amount, city, 'BRANCH', description]);
  return classify(result);
}

/* ------------------------------------------------------------ customers */
async function searchCustomers(q, page, pageSize) {
  const like = `%${q}%`;
  const idMatch = /^\d+$/.test(q) ? Number(q) : -1;
  const where = q ? `WHERE c.customer_id = ? OR c.full_name LIKE ? OR c.cnic LIKE ? OR c.phone LIKE ? OR c.email LIKE ?` : '';
  const params = q ? [idMatch, like, like, like, like] : [];
  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM Customer c ${where}`, params);
  const [rows] = await pool.query(
    `SELECT c.customer_id, c.full_name, c.cnic, c.phone, c.email, c.city, c.status, c.branch_id, p.accounts, p.total_balance
       FROM Customer c JOIN vw_customer_portfolio p ON p.customer_id = c.customer_id ${where}
      ORDER BY c.customer_id LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
  return { items: rows.map((r) => ({ ...r, cnic: maskCnic(r.cnic) })), page, pageSize, total: Number(total), pages: Math.max(1, Math.ceil(total / pageSize)) };
}

async function customerDetail(id) {
  const [[c]] = await pool.execute(
    `SELECT c.*, b.branch_name FROM Customer c JOIN Branch b ON b.branch_id = c.branch_id WHERE c.customer_id = ?`, [id]);
  if (!c) throw notFound('Customer not found');
  const [accounts] = await pool.execute(
    `SELECT a.account_id, a.account_no, a.balance, a.status, a.open_date, t.type_name, t.category, b.branch_name
       FROM Account a JOIN Account_Type t ON t.type_id = a.type_id JOIN Branch b ON b.branch_id = a.branch_id WHERE a.customer_id = ? ORDER BY a.account_id`, [id]);
  const [loans] = await pool.execute('SELECT loan_id, loan_type, principal, outstanding_amount, status, applied_on FROM Loan WHERE customer_id = ? ORDER BY loan_id DESC', [id]);
  const [cards] = await pool.execute(
    `SELECT cd.card_id, cd.account_id, cd.card_no, cd.card_type, cd.status, cd.expiry_date FROM Card cd JOIN Account a ON a.account_id = cd.account_id WHERE a.customer_id = ?`, [id]);
  // staff explicitly need the full CNIC to verify identity at the counter; cards stay masked.
  return { customer: c, accounts, loans, cards: cards.map(({ card_no, ...r }) => ({ ...r, card_no_masked: maskCard(card_no) })) };
}

async function registerCustomer(user, b) {
  const branch = user.role === 'TELLER' ? (await staffBranch(user)) : null;
  const branchId = user.role === 'TELLER' ? branch.branch_id : (b.branch_id ?? (await staffBranch(user)).branch_id);
  if (user.role === 'TELLER' && b.branch_id && b.branch_id !== branchId) throw forbidden('Tellers can only register customers at their own branch');
  const created = await withTransaction(async (conn) => {
    const [r] = await conn.execute(
      `INSERT INTO Customer (full_name, cnic, dob, gender, phone, email, city, address, occupation, monthly_income, branch_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,   // credit_score omitted -> DB default 500
      [b.full_name, b.cnic, b.dob, b.gender, b.phone, b.email, b.city, b.address, b.occupation || null, b.monthly_income, branchId]);
    const customerId = r.insertId;
    let account = null;
    if (b.account_type_id) account = await openAccountTx(conn, { customerId, typeId: b.account_type_id, branchId });
    return { customer_id: customerId, account, branchId };
  });
  // The initial deposit goes through sp_post_transaction (it manages its own transaction), so it runs after the commit.
  let initialDeposit = null;
  if (created.account && b.initial_deposit) {
    initialDeposit = await withConnection(async (conn) => {
      const c = await deposit(conn, created.account.account_id, b.initial_deposit, (await pool.execute('SELECT city FROM Branch WHERE branch_id = ?', [created.branchId]))[0][0].city, 'Opening deposit');
      return { success: c.ok, message: c.message };
    });
  }
  return { customer_id: created.customer_id, account: created.account, initial_deposit: initialDeposit };
}

async function openAccount(user, b) {
  const [[c]] = await pool.execute('SELECT customer_id, branch_id, status FROM Customer WHERE customer_id = ?', [b.customer_id]);
  if (!c) throw notFound('Customer not found');
  if (c.status !== 'ACTIVE') throw badRequest(`Customer is ${c.status}; accounts can only be opened for ACTIVE customers`);
  const [[t]] = await pool.execute('SELECT type_id, min_balance FROM Account_Type WHERE type_id = ?', [b.type_id]);
  if (!t) throw badRequest('Unknown account type');
  const account = await withTransaction((conn) => openAccountTx(conn, { customerId: c.customer_id, typeId: b.type_id, branchId: c.branch_id }));
  let initialDeposit = null;
  if (b.initial_deposit) {
    const branch = await staffBranch(user);
    initialDeposit = await withConnection(async (conn) => {
      const r = await deposit(conn, account.account_id, b.initial_deposit, branch.city, 'Opening deposit');
      return { success: r.ok, message: r.message };
    });
  }
  return { ...account, initial_deposit: initialDeposit };
}

/* ------------------------------------------------------------ cash counter */
async function postCashTransaction(user, b) {
  const [[acc]] = await pool.execute('SELECT account_id FROM Account WHERE account_id = ?', [b.account_id]);
  if (!acc) throw notFound('Account not found');
  const branch = await staffBranch(user);
  const catName = { DEPOSIT: 'Cash Deposit', WITHDRAWAL: 'Cash Withdrawal', PAYMENT: 'Shopping' }[b.type];
  const [[cat]] = b.category_id
    ? await pool.execute('SELECT category_id FROM Transaction_Category WHERE category_id = ?', [b.category_id])
    : await pool.execute('SELECT category_id FROM Transaction_Category WHERE category_name = ?', [catName]);
  if (!cat) throw badRequest('Unknown category');
  return withConnection(async (conn) => {
    const { result } = await callWithOut(conn, 'sp_post_transaction',
      [b.account_id, cat.category_id, b.type, b.amount, branch.city, b.type === 'PAYMENT' ? 'POS' : 'BRANCH', b.description || `${b.type === 'PAYMENT' ? 'Payment' : 'Cash ' + b.type.toLowerCase()} at ${branch.branch_name} (teller #${user.empId})`]);
    const c = classify(result);
    const [[bal]] = await conn.execute('SELECT balance FROM Account WHERE account_id = ?', [b.account_id]);
    return { success: c.ok, status: c.kind, message: c.message, detail: c.raw, balance: bal.balance, hardFail: c.hardFail };
  });
}

async function updateCustomer(user, id, b) {
  const [[cur]] = await pool.execute('SELECT * FROM Customer WHERE customer_id = ?', [id]);
  if (!cur) throw notFound('Customer not found');
  if (b.status && user.role !== 'ADMIN') throw forbidden('Only an admin can change a customer status');
  const n = { ...cur, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) };
  await pool.execute(
    'UPDATE Customer SET phone=?, email=?, city=?, address=?, occupation=?, monthly_income=?, status=? WHERE customer_id=?',
    [n.phone, n.email, n.city, n.address, n.occupation ?? null, n.monthly_income, n.status, id]);
  return { customer_id: id };
}

async function accountSummary(accountId) {
  const [[a]] = await pool.execute(
    `SELECT a.account_id, a.account_no, a.balance, a.status, c.customer_id, c.full_name, t.type_name FROM Account a
       JOIN Customer c ON c.customer_id = a.customer_id JOIN Account_Type t ON t.type_id = a.type_id WHERE a.account_id = ?`, [accountId]);
  if (!a) throw notFound('Account not found');
  return a;
}

module.exports = { updateCustomer, searchCustomers, customerDetail, registerCustomer, openAccount, postCashTransaction, accountSummary, monthlyStatement, accountTransactions };
