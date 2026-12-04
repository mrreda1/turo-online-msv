require('dotenv').config();
const path = require('path');
const crypto = require('crypto');

module.exports = {
  port: Number(process.env.PORT) || 4000,
  dbPath: process.env.DB_PATH || path.join(__dirname, '../../data/exam.db'),
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  jwtExpiresIn: '8h',
  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'Turo@adm!n$kangaroo',
  },
  employeeIdLength: Number(process.env.EMPLOYEE_ID_LENGTH) || 0,
  submitGraceSeconds: Number(process.env.SUBMIT_GRACE_SECONDS) || 30,
  corsOrigin: process.env.CORS_ORIGIN || 'turo-online-msv.vercel.app',
  lobs: ['us', 'au', 'uk', 'host_claims', 'tier1', 'spanish', 'canada_french'],
};
