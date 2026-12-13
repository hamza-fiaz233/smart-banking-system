const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Money arrives from the API as exact strings ("1071750.00"); format as Rs. 1,071,750.00 */
export const fmtPKR = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if (Number.isNaN(n)) return '—';
  return `${n < 0 ? '-' : ''}Rs. ${nf.format(Math.abs(n))}`;
};
export const fmtCompact = (v) => {
  const n = Number(v) || 0;
  const trim = (x) => String(Number(x.toFixed(2)));
  if (Math.abs(n) >= 1e7) return `${trim(n / 1e7)} Cr`;
  if (Math.abs(n) >= 1e5) return `${trim(n / 1e5)} Lac`;
  return nf.format(n).replace('.00', '');
};
export const fmtInt = (v) => new Intl.NumberFormat('en-US').format(Number(v) || 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m) => MONTHS[m - 1];
export const monShort = (m) => MON[m - 1];
// dates come back as plain strings (dateStrings:true) - parse by hand so no timezone shifts happen
export const fmtDate = (s) => {
  if (!s) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}` : s;
};
export const fmtDateTime = (s) => {
  if (!s) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return s;
  const h = Number(m[4]);
  return `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}, ${((h + 11) % 12) + 1}:${m[5]} ${h < 12 ? 'am' : 'pm'}`;
};
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const titleCase = (s = '') => s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** EMI = P*r*(1+r)^n / ((1+r)^n - 1), r = annual/1200 - same formula as sp_loan_approval */
export const emi = (principal, annualRate, months) => {
  const P = Number(principal); const n = Number(months); const r = Number(annualRate) / 1200;
  if (!P || !n) return 0;
  if (r === 0) return Math.round((P / n) * 100) / 100;
  const f = Math.pow(1 + r, n);
  return Math.round(((P * r * f) / (f - 1)) * 100) / 100;
};
