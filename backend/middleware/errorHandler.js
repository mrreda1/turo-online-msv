const HttpError = require('../utils/httpError');

function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });

  const code = String(err.code || '');
  if (code.startsWith('SQLITE_CONSTRAINT_UNIQUE')) {
    const field = /(\w+)\.(\w+)$/.exec(err.message)?.[2];
    const label = { employee_id: 'employee ID', email: 'email', token: 'token' }[field] || 'value';
    return res.status(409).json({ error: `That ${label} already exists` });
  }
  if (code.startsWith('SQLITE_CONSTRAINT')) return res.status(400).json({ error: 'Invalid data' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
}

module.exports = { notFound, errorHandler };
