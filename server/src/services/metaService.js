const { pool } = require('../config/db');
const { LOAN_TYPES } = require('../utils/loanTypes');
module.exports = {
  categories: async () => (await pool.query('SELECT category_id, category_name, category_group FROM Transaction_Category ORDER BY category_id'))[0],
  accountTypes: async () => (await pool.query('SELECT type_id, type_name, category, profit_rate, min_balance, zakat_applicable FROM Account_Type ORDER BY type_id'))[0],
  branches: async () => (await pool.query('SELECT branch_id, branch_name, city FROM Branch ORDER BY branch_id'))[0],
  loanTypes: () => Object.entries(LOAN_TYPES).map(([loan_type, v]) => ({ loan_type, ...v })),
};
