const jwt = require('jsonwebtoken');
const config = require('../config');
const HttpError = require('../utils/httpError');

module.exports = function requireAdmin(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Admin login required');
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (payload.role !== 'admin') throw new Error('not admin');
    req.admin = payload;
    next();
  } catch {
    throw new HttpError(401, 'Session expired, please log in again');
  }
};
