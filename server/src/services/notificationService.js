const { pool } = require('../config/db');
const { zakatGuardian } = require('./customerService');

/**
 * Notifications are DERIVED from the data the bank already holds (no extra table, nothing written):
 * transactions, fraud alerts, loan decisions, installments and Zakat resets.
 * The browser remembers which ones the user has already seen.
 */
const pkr = (v) => `Rs. ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tail = (no) => `…${String(no).slice(-6)}`;
const CREDIT = new Set(['DEPOSIT', 'TRANSFER_IN']);
const label = (s) => s.toLowerCase().replace(/_/g, ' ');

async function customerNotifications(customerId) {
  const out = [];

  const [txns] = await pool.execute(
    `SELECT t.txn_id, t.txn_type, t.amount, t.txn_date, t.description, a.account_no
       FROM Transactions t JOIN Account a ON a.account_id = t.account_id
      WHERE a.customer_id = ? AND t.txn_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      ORDER BY t.txn_date DESC, t.txn_id DESC LIMIT 15`, [customerId]);
  for (const t of txns) {
    const credit = CREDIT.has(t.txn_type);
    out.push({
      id: `txn-${t.txn_id}`, type: 'transaction', tone: credit ? 'success' : 'info', at: t.txn_date, link: '/accounts',
      title: credit ? 'Money received' : t.txn_type === 'LOAN_PAYMENT' ? 'Loan installment paid' : 'Money spent',
      message: `${credit ? '+' : '−'} ${pkr(t.amount)} on ${tail(t.account_no)}${t.description ? ` · ${t.description}` : ''}`,
    });
  }

  const [alerts] = await pool.execute(
    `SELECT f.alert_id, f.severity, f.status, f.alert_time, t.amount, a.account_no
       FROM Fraud_Alert f JOIN Transactions t ON t.txn_id = f.txn_id JOIN Account a ON a.account_id = t.account_id
      WHERE a.customer_id = ? AND f.alert_time >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      ORDER BY f.alert_time DESC LIMIT 8`, [customerId]);
  for (const f of alerts) {
    out.push({
      id: `fraud-${f.alert_id}`, type: 'security', tone: f.severity === 'HIGH' ? 'danger' : 'warn', at: f.alert_time, link: '/accounts',
      title: 'Unusual activity flagged',
      message: `A payment of ${pkr(f.amount)} on ${tail(f.account_no)} was flagged for review (${label(f.status)}). If this wasn't you, contact the bank.`,
    });
  }

  const [loans] = await pool.execute(
    `SELECT loan_id, loan_type, principal, status, applied_on, remarks FROM Loan
      WHERE customer_id = ? AND applied_on >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) ORDER BY loan_id DESC LIMIT 5`, [customerId]);
  for (const l of loans) {
    const ok = ['ACTIVE', 'CLOSED'].includes(l.status);
    out.push({
      id: `loan-${l.loan_id}`, type: 'loan', tone: ok ? 'success' : l.status === 'REJECTED' ? 'warn' : 'info', at: l.applied_on, link: '/loans',
      title: ok ? 'Loan approved' : l.status === 'REJECTED' ? 'Loan application rejected' : 'Loan under review',
      message: `${label(l.loan_type)} loan #${l.loan_id} of ${pkr(l.principal)}${l.status === 'REJECTED' && l.remarks ? ` · ${l.remarks}` : ''}`,
    });
  }

  const [due] = await pool.execute(
    `SELECT i.installment_id, i.installment_no, i.due_date, i.amount_due, i.status, l.loan_id, DATEDIFF(i.due_date, CURDATE()) AS days
       FROM Loan_Installment i JOIN Loan l ON l.loan_id = i.loan_id
      WHERE l.customer_id = ? AND l.status = 'ACTIVE' AND i.paid_on IS NULL AND i.due_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
      ORDER BY i.due_date LIMIT 6`, [customerId]);
  for (const i of due) {
    const days = Number(i.days);
    out.push({
      id: `inst-${i.installment_id}-${days < 0 ? 'late' : 'due'}`, type: 'loan', tone: days < 0 ? 'danger' : 'warn', at: i.due_date, link: '/loans',
      title: days < 0 ? 'Installment overdue' : days === 0 ? 'Installment due today' : `Installment due in ${days} day${days === 1 ? '' : 's'}`,
      message: `Loan #${i.loan_id} installment #${i.installment_no} · ${pkr(i.amount_due)}`,
    });
  }

  // Zakat Guardian: a transaction in the last 30 days that restarted the Zakat year
  const g = await zakatGuardian(customerId);
  const cutoff = Date.now() - 30 * 86400000;
  for (const a of g.accounts) {
    if (a.state === 'WAITING' && a.cause && Date.parse(a.cause.txn_date.replace(' ', 'T')) >= cutoff) {
      out.push({
        id: `zakat-${a.cause.txn_id}`, type: 'zakat', tone: 'warn', at: a.cause.txn_date, link: '/zakat',
        title: 'Zakat year restarted',
        message: `A ${label(a.cause.txn_type)} of ${pkr(a.cause.amount)} took ${tail(a.account_no)} below the Nisab. It qualifies again on ${a.eligible_from}.`,
      });
    }
  }
  return out;
}

async function adminNotifications() {
  const out = [];
  const [alerts] = await pool.query(
    `SELECT f.alert_id, f.alert_type, f.severity, f.alert_time, t.amount, c.full_name
       FROM Fraud_Alert f JOIN Transactions t ON t.txn_id = f.txn_id JOIN Account a ON a.account_id = t.account_id JOIN Customer c ON c.customer_id = a.customer_id
      WHERE f.status = 'OPEN' ORDER BY f.alert_time DESC LIMIT 10`);
  for (const f of alerts) {
    out.push({
      id: `fraud-${f.alert_id}`, type: 'security', tone: f.severity === 'HIGH' ? 'danger' : 'warn', at: f.alert_time, link: '/admin/fraud',
      title: `${f.severity === 'HIGH' ? 'High-severity' : 'New'} fraud alert`, message: `${label(f.alert_type)} · ${pkr(f.amount)} · ${f.full_name}`,
    });
  }
  const [[m]] = await pool.query(
    `SELECT COUNT(DISTINCT l.loan_id) AS loans FROM Loan l JOIN Loan_Installment i ON i.loan_id = l.loan_id WHERE l.status = 'ACTIVE' AND i.status = 'MISSED' AND i.paid_on IS NULL`);
  if (Number(m.loans) > 0) {
    out.push({ id: `missed-${m.loans}`, type: 'loan', tone: 'warn', at: new Date().toISOString().slice(0, 10), link: '/admin/loans',
      title: 'Loans with missed installments', message: `${m.loans} active loan${Number(m.loans) === 1 ? ' has' : 's have'} at least one missed installment.` });
  }
  return out;
}

async function notificationsFor(user) {
  let items = [];
  if (user.role === 'CUSTOMER') items = await customerNotifications(user.customerId);
  else if (user.role === 'ADMIN') items = await adminNotifications();
  items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return { items: items.slice(0, 25), serverTime: new Date().toISOString() };
}

module.exports = { notificationsFor };
