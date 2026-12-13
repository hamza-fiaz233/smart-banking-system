const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');

const api = () => request(app);
const tokens = {};
async function login(username, password) {
  if (tokens[username]) return tokens[username];
  const r = await api().post('/api/auth/login').send({ username, password });
  if (r.status !== 200) throw new Error(`login failed for ${username}: ${r.status} ${JSON.stringify(r.body)}`);
  return (tokens[username] = r.body.token);
}
const as = {
  ali: () => login('ali', 'Customer@123'), ayesha: () => login('ayesha', 'Customer@123'), bilal: () => login('bilal', 'Customer@123'),
  teller: () => login('teller', 'Teller@123'), admin: () => login('admin', 'Admin@123'),
};
const bearer = (t) => ({ Authorization: `Bearer ${t}` });
const balance = async (id) => (await pool.execute('SELECT balance FROM Account WHERE account_id = ?', [id]))[0][0].balance;
module.exports = { api, as, bearer, balance, pool, login };
