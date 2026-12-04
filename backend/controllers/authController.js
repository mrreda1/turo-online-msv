const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const HttpError = require('../utils/httpError');

const passwordHash = bcrypt.hashSync(config.admin.password, 10);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

exports.login = (req, res) => {
  const { username, password } = req.body || {};
  const userOk = crypto.timingSafeEqual(sha(username), sha(config.admin.username));
  const passOk = bcrypt.compareSync(String(password || ''), passwordHash);
  if (!userOk || !passOk) throw new HttpError(401, 'Wrong username or password');
  const token = jwt.sign({ role: 'admin', sub: config.admin.username }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
  res.json({ token });
};

exports.me = (req, res) => res.json({ username: req.admin.sub });