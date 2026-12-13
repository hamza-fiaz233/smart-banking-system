class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (m, d) => new AppError(400, m, 'BAD_REQUEST', d);
const forbidden = (m = 'You do not have access to this resource') => new AppError(403, m, 'FORBIDDEN');
const notFound = (m = 'Not found') => new AppError(404, m, 'NOT_FOUND');
const unauthorized = (m = 'Authentication required') => new AppError(401, m, 'UNAUTHORIZED');
module.exports = { AppError, badRequest, forbidden, notFound, unauthorized };
