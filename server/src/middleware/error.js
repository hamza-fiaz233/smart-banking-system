const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

const notFoundHandler = (req, res) =>
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl}`, code: 'NOT_FOUND' } });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const fields = {};
    err.issues.forEach((i) => { const k = i.path.join('.') || '_'; if (!fields[k]) fields[k] = i.message; });
    return res.status(400).json({ error: { message: Object.values(fields)[0] || 'Invalid input', code: 'VALIDATION', fields } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { message: err.message, code: err.code, details: err.details } });
  }
  // MySQL: SIGNAL SQLSTATE '45000' from triggers/procedures -> show MESSAGE_TEXT
  if (err && err.sqlState === '45000') {
    return res.status(400).json({ error: { message: err.sqlMessage, code: 'DB_RULE' } });
  }
  if (err && err.errno === 1062) {
    return res.status(409).json({ error: { message: 'That value already exists (duplicate)', code: 'DUPLICATE' } });
  }
  if (err && err.errno === 3819) {
    return res.status(400).json({ error: { message: 'A value violates a database rule (check constraint)', code: 'DB_CHECK' } });
  }
  if (err && (err.errno === 1452 || err.errno === 1451)) {
    return res.status(400).json({ error: { message: 'Referenced record does not exist or is still in use', code: 'DB_FK' } });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Malformed JSON body', code: 'BAD_JSON' } });
  }
  console.error('[unhandled]', err);
  res.status(500).json({ error: { message: 'Unexpected server error', code: 'INTERNAL' } });
};
module.exports = { errorHandler, notFoundHandler };
