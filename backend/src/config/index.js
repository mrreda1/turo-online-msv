require('dotenv').config();
const crypto = require('crypto');

const onVercel = !!process.env.VERCEL;
const isProd = process.env.NODE_ENV === 'production' || onVercel;

/** In production a missing secret is a deploy mistake, so fail loudly instead of falling back. */
function need(name, devFallback) {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`Missing required environment variable: ${name}`);
  return devFallback;
}

const jwtSecret = need('JWT_SECRET', crypto.randomBytes(32).toString('hex'));
if (isProd && jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');

module.exports = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  // MongoDB Atlas connection string, e.g. mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/
  // Locally it falls back to a MongoDB on this machine.
  mongoUri: onVercel ? need('MONGODB_URI') : process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  mongoDb: process.env.MONGODB_DB || 'exam_platform',
  jwtSecret,
  jwtExpiresIn: '8h',
  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: need('ADMIN_PASSWORD', 'Turo@adm!n$kangaroo'),
  },
  employeeIdLength: Number(process.env.EMPLOYEE_ID_LENGTH) || 0,
  submitGraceSeconds: Number(process.env.SUBMIT_GRACE_SECONDS) || 30,
  corsOrigin: process.env.CORS_ORIGIN || '',
  lobs: ['us', 'au', 'uk', 'host_claims', 'tier1', 'spanish', 'canada_french'],
};
