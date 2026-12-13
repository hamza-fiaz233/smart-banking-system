// Rates are decided by the bank (server side). The customer only picks the type, amount and tenure.
const LOAN_TYPES = {
  PERSONAL:  { annual_rate: 16.0, label: 'Personal' },
  HOME:      { annual_rate: 11.0, label: 'Home' },
  AUTO:      { annual_rate: 14.0, label: 'Auto' },
  BUSINESS:  { annual_rate: 13.0, label: 'Business' },
  EDUCATION: { annual_rate: 10.0, label: 'Education' },
};
module.exports = { LOAN_TYPES };
