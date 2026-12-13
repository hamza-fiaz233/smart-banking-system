const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { pool } = require('../config/db');
const { unauthorized, forbidden } = require('../utils/errors');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Verifies the Bearer token AND re-reads the user, so deactivated users lose access immediately. */
const authenticate = wrap(async (req, _res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) throw unauthorized();
  let payload;
  try { payload = jwt.verify(token, env.jwtSecret); }
  catch (e) { throw unauthorized(e.name === 'TokenExpiredError' ? 'Session expired, please sign in again' : 'Invalid token'); }
  const [rows] = await pool.execute(
    'SELECT user_id, username, role, customer_id, emp_id, is_active FROM App_User WHERE user_id = ?', [payload.sub]);
  const u = rows[0];
  if (!u || !u.is_active) throw unauthorized('Account disabled or not found');
  req.user = { id: u.user_id, username: u.username, role: u.role, customerId: u.customer_id, empId: u.emp_id };
  next();
});

/** authorize('ADMIN') / authorize('TELLER','ADMIN') */
const authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(forbidden('Your role is not allowed to do this'));

/** Customer routes: the logged-in user must be a CUSTOMER; req.customerId comes from the token's DB row only. */
const customerOnly = [authorize('CUSTOMER'), (req, _res, next) => { req.customerId = req.user.customerId; next(); }];

const signToken = (user) =>
  jwt.sign({ sub: user.user_id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

module.exports = { authenticate, authorize, customerOnly, signToken, wrap };
