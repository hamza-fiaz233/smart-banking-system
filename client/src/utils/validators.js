// Mirrors of the DB CHECK constraints (the server enforces the same rules).
export const CNIC_RE = /^[0-9]{5}-[0-9]{7}-[0-9]$/;
export const PHONE_RE = /^03[0-9]{2}-[0-9]{7}$/;
export const IBAN_RE = /^PK[0-9]{2}[A-Z]{4}[0-9]{16}$/;
export const MAX_DOB = '2008-12-31';
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const amountError = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return 'Enter an amount';
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(s)) return 'Use numbers with at most 2 decimals';
  if (Number(s) <= 0) return 'Amount must be greater than 0';
  return '';
};
export const required = (v, label) => (String(v ?? '').trim() ? '' : `${label} is required`);

/** run [[field, errorString], ...] -> {field: message} (empty messages dropped) */
export const collect = (pairs) => Object.fromEntries(pairs.filter(([, m]) => m));

// auto-format helpers so people can just type digits
export const maskCnicInput = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
};
export const maskPhoneInput = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
};
