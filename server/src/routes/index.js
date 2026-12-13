const express = require('express');
const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');
const { authenticate, authorize, customerOnly, wrap } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const V = require('../utils/validation');
const { z } = V;
const { LOAN_TYPES } = require('../utils/loanTypes');
const auth = require('../controllers/authController');
const my = require('../controllers/myController');
const staff = require('../controllers/staffController');
const admin = require('../controllers/adminController');
const meta = require('../controllers/metaController');
const notif = require('../controllers/notificationController');

const router = express.Router();
const w = (fn) => wrap(fn);

const page = { page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) };
const idParam = z.object({ id: V.id });
const ymQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), month: z.coerce.number().int().min(1).max(12).optional() });
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional().or(z.literal('').transform(() => undefined));

/* ------------------------------------------------------------- auth */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: env.loginRateMax, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: 'Too many login attempts. Try again in 15 minutes.', code: 'RATE_LIMIT' } },
});
router.post('/auth/login', loginLimiter, validate({ body: z.object({ username: z.string().trim().min(1, 'Username is required').max(40), password: z.string().min(1, 'Password is required').max(100) }) }), w(auth.login));
router.get('/auth/me', authenticate, w(auth.me));

/* ------------------------------------------------------------- notifications (any logged-in role; derived, read-only) */
router.get('/notifications', authenticate, w(notif.list));

/* ------------------------------------------------------------- reference data */
router.get('/meta/categories', authenticate, w(meta.categories));
router.get('/meta/account-types', authenticate, w(meta.accountTypes));
router.get('/meta/branches', authenticate, w(meta.branches));
router.get('/meta/loan-types', authenticate, w(meta.loanTypes));

/* ------------------------------------------------------------- customer self-service */
const mine = express.Router();
mine.use(authenticate, ...customerOnly);
mine.get('/profile', w(my.profile));
mine.patch('/profile', validate({ body: z.object({ phone: V.phone.optional(), email: z.string().trim().email('Enter a valid email').max(80).optional(),
  city: V.trimmed(2, 40, 'City').optional(), address: V.trimmed(3, 120, 'Address').optional(), occupation: z.string().trim().max(50).optional() }) }), w(my.updateProfile));
mine.get('/accounts', w(my.accounts));
mine.get('/accounts/:id/statement', validate({ params: idParam, query: ymQuery }), w(my.statement));
mine.get('/accounts/:id/transactions', validate({ params: idParam, query: z.object(page) }), w(my.accountTxns));
mine.get('/transactions/recent', validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(8) }) }), w(my.recent));
mine.get('/spending', w(my.spending));
mine.get('/savings', w(my.savings));
const goalBody = {
  goal_name: V.trimmed(2, 60, 'Goal name'), target_amount: V.money,
  roundup_enabled: z.boolean().default(true), target_date: optDate,
};
mine.post('/savings', validate({ body: z.object({ account_id: V.id, ...goalBody }) }), w(my.createGoal));
mine.put('/savings/:id', validate({ params: idParam, body: z.object({
  goal_name: goalBody.goal_name.optional(), target_amount: V.money.optional(), roundup_enabled: z.boolean().optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), status: z.enum(['ACTIVE', 'CANCELLED']).optional() }) }), w(my.updateGoal));
mine.get('/cards', w(my.cards));
mine.get('/beneficiaries', w(my.beneficiaries));
mine.post('/beneficiaries', validate({ body: z.object({
  beneficiary_name: V.trimmed(2, 60, 'Name'), beneficiary_account_no: z.string().trim().toUpperCase().regex(V.IBAN_RE, 'Account must look like PK36SBNK0101000000000001 (24 characters)'),
  bank_name: V.trimmed(2, 40, 'Bank name'), nickname: z.string().trim().max(30).optional() }) }), w(my.addBeneficiary));
mine.delete('/beneficiaries/:id', validate({ params: idParam }), w(my.deleteBeneficiary));
mine.post('/transfer', validate({ body: z.object({
  from_account_id: V.id, amount: V.money, channel: z.enum(['ONLINE', 'MOBILE']).default('ONLINE'),
  to_account_no: z.string().trim().toUpperCase().regex(V.IBAN_RE, 'Enter a valid 24-character account number').optional(), beneficiary_id: V.id.optional() })
  .refine((b) => !!b.to_account_no !== !!b.beneficiary_id, { message: 'Choose a destination: an account number or a saved beneficiary', path: ['to_account_no'] }) }), w(my.transfer));
mine.get('/loans', w(my.loans));
mine.get('/loans/:id/installments', validate({ params: idParam }), w(my.installments));
mine.post('/loans/apply', validate({ body: z.object({
  account_id: V.id, loan_type: z.enum(Object.keys(LOAN_TYPES)), principal: V.money, tenure_months: z.coerce.number().int().min(3, 'Minimum tenure is 3 months').max(360, 'Maximum tenure is 360 months') }) }), w(my.applyLoan));
mine.post('/loans/:id/installments/:no/pay', validate({ params: z.object({ id: V.id, no: V.id }), body: z.object({ account_id: V.id }) }), w(my.payInstallment));
mine.get('/zakat', w(my.zakat));
mine.get('/zakat/guardian', w(my.guardian));
mine.post('/zakat/:accountId/calculate', validate({ params: z.object({ accountId: V.id }) }), w(my.calcZakat));
mine.get('/credit-score', w(my.creditScore));
router.use('/my', mine);

/* ------------------------------------------------------------- teller (+ admin) */
const counter = [authenticate, authorize('TELLER', 'ADMIN')];
router.get('/customers', ...counter, validate({ query: z.object({ search: z.string().trim().max(60).default(''), ...page }) }), w(staff.search));
router.get('/customers/:id', ...counter, validate({ params: idParam }), w(staff.customer));
router.post('/customers', ...counter, validate({ body: z.object({
  full_name: V.trimmed(2, 60, 'Full name'), cnic: V.cnic, dob: V.dob, gender: z.enum(['M', 'F']), phone: V.phone,
  email: z.string().trim().email('Enter a valid email').max(80), city: V.trimmed(2, 40, 'City'), address: V.trimmed(3, 120, 'Address'),
  occupation: z.string().trim().max(50).optional(), monthly_income: z.coerce.number().min(0, 'Income cannot be negative').max(1e10),
  branch_id: V.id.optional(), account_type_id: V.id.optional(), initial_deposit: V.money.optional() }) }), w(staff.register));
router.patch('/customers/:id', ...counter, validate({ params: idParam, body: z.object({
  phone: V.phone.optional(), email: z.string().trim().email().max(80).optional(), city: V.trimmed(2, 40).optional(), address: V.trimmed(3, 120).optional(),
  occupation: z.string().trim().max(50).optional(), monthly_income: z.coerce.number().min(0).max(1e10).optional(), status: z.enum(['ACTIVE', 'SUSPENDED', 'CLOSED']).optional() }) }), w(staff.update));
router.post('/accounts', ...counter, validate({ body: z.object({ customer_id: V.id, type_id: V.id, initial_deposit: V.money.optional() }) }), w(staff.openAccount));
router.get('/accounts/:id', ...counter, validate({ params: idParam }), w(staff.account));
router.get('/accounts/:id/statement', ...counter, validate({ params: idParam, query: ymQuery }), w(staff.statement));
router.get('/accounts/:id/transactions', ...counter, validate({ params: idParam, query: z.object(page) }), w(staff.txns));
router.post('/transactions', ...counter, validate({ body: z.object({
  account_id: V.id, type: z.enum(['DEPOSIT', 'WITHDRAWAL', 'PAYMENT']), amount: V.money, category_id: V.id.optional(), description: z.string().trim().max(150).optional() }) }), w(staff.post));

/* ------------------------------------------------------------- admin only */
const adm = express.Router();
adm.use(authenticate, authorize('ADMIN'));
adm.get('/dashboard', w(admin.dashboard));
adm.get('/fraud-alerts', validate({ query: z.object({ status: z.enum(['OPEN', 'REVIEWED', 'FALSE_POSITIVE', 'CONFIRMED', 'ALL']).default('OPEN') }) }), w(admin.alerts));
adm.patch('/fraud-alerts/:id', validate({ params: idParam, body: z.object({ status: z.enum(['REVIEWED', 'FALSE_POSITIVE', 'CONFIRMED']) }) }), w(admin.review));
adm.get('/loans', validate({ query: z.object({ status: z.enum(['PENDING', 'ACTIVE', 'REJECTED', 'CLOSED']).optional() }) }), w(admin.loans));
adm.get('/loans/:id', validate({ params: idParam }), w(admin.loan));
adm.get('/audit-log', validate({ query: z.object({ ...page, table: z.string().trim().max(30).optional().or(z.literal('').transform(() => undefined)), from: optDate, to: optDate }) }), w(admin.audit));
adm.post('/zakat/run', w(admin.zakatRun));
adm.get('/credit-ratings', w(admin.ratings));
adm.get('/users', w(admin.users));
adm.post('/users', validate({ body: z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9_.-]{3,40}$/, 'Username: 3-40 letters, digits, . _ -'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72), role: z.enum(['ADMIN', 'TELLER', 'CUSTOMER']),
  customer_id: V.id.optional(), emp_id: V.id.optional() }) }), w(admin.createUser));
adm.patch('/users/:id', validate({ params: idParam, body: z.object({ is_active: z.boolean().optional(), password: z.string().min(8).max(72).optional() }) }), w(admin.updateUser));
router.use('/admin', adm);

module.exports = router;
