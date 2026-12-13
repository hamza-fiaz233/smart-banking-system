const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  loginRateMax: Number(process.env.LOGIN_RATE_MAX) || 10,
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'smartbank_app',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'smartbank',
    // MySQL 8 defaults to caching_sha2_password; over a non-TLS local connection the driver needs this to complete the first login.
    // Keep it true for local/Docker dev; for a remote DB set DB_ALLOW_PUBLIC_KEY=false and use TLS.
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY !== 'false',
  },
};

function assertEnv() {
  if (!env.jwtSecret || env.jwtSecret === 'replace-me' || env.jwtSecret.length < 16) {
    throw new Error('JWT_SECRET is missing or too short. Run `npm run setup` (or set a long random value in server/.env).');
  }
}

module.exports = { env, assertEnv };
