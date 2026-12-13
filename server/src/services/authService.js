const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { signToken } = require('../middleware/auth');
const { AppError, unauthorized } = require('../utils/errors');
const { maskCnic } = require('../utils/mask');

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10); // equalises timing for unknown users

async function profileFor(u) {
  if (u.role === 'CUSTOMER') {
    const [[c]] = await pool.execute(
      `SELECT customer_id, full_name, cnic, email, phone, city, branch_id, credit_score, status FROM Customer WHERE customer_id = ?`, [u.customer_id]);
    return c && { id: c.customer_id, fullName: c.full_name, cnic: maskCnic(c.cnic), email: c.email, phone: c.phone, city: c.city, branchId: c.branch_id, status: c.status };
  }
  const [[e]] = await pool.execute(
    `SELECT e.emp_id, e.full_name, e.email, e.emp_role, e.branch_id, b.branch_name, b.city
       FROM Employee e JOIN Branch b ON b.branch_id = e.branch_id WHERE e.emp_id = ?`, [u.emp_id]);
  return e && { id: e.emp_id, fullName: e.full_name, email: e.email, empRole: e.emp_role, branchId: e.branch_id, branchName: e.branch_name, city: e.city };
}

async function login(username, password) {
  const [rows] = await pool.execute('SELECT * FROM App_User WHERE username = ?', [username]);
  const u = rows[0];
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) throw unauthorized('Wrong username or password');
  if (!u.is_active) throw new AppError(403, 'This login has been disabled. Contact the bank.', 'DISABLED');
  return {
    token: signToken(u),
    user: { id: u.user_id, username: u.username, role: u.role, customerId: u.customer_id, empId: u.emp_id, profile: await profileFor(u) },
  };
}

async function me(user) {
  const [[u]] = await pool.execute('SELECT * FROM App_User WHERE user_id = ?', [user.id]);
  return { id: u.user_id, username: u.username, role: u.role, customerId: u.customer_id, empId: u.emp_id, profile: await profileFor(u) };
}

module.exports = { login, me };
