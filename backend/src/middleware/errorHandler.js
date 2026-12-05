const HttpError = require('../utils/httpError');

function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || /index: (\w+?)_1/.exec(String(err.message))?.[1];
    const label = { employee_id: 'employee ID', email_lower: 'email', email: 'email', token: 'token' }[field] || 'value';
    return res.status(409).json({ error: `That ${label} already exists` });
  }
  if (err.name === 'MongoServerSelectionError' || err.name === 'MongoNetworkError') {
    console.error(err);
    return res.status(503).json({ error: 'The database is not reachable right now. Try again in a moment.' });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
}

module.exports = { notFound, errorHandler };
