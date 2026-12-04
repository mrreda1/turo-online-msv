const config = require('../config');
const HttpError = require('../utils/httpError');
const userModel = require('../models/userModel');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(body, row) {
  const employee_id = String(body?.employee_id ?? '').trim();
  const name = String(body?.name ?? '').trim();
  const email = String(body?.email ?? '').trim();
  const prefix = row ? `Row ${row}: ` : '';
  if (!/^\d+$/.test(employee_id)) throw new HttpError(400, `${prefix}Employee ID must contain digits only`);
  if (config.employeeIdLength && employee_id.length !== config.employeeIdLength) {
    throw new HttpError(400, `${prefix}Employee ID must be exactly ${config.employeeIdLength} digits`);
  }
  if (!name) throw new HttpError(400, `${prefix}Name is required`);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, `${prefix}Enter a valid email address`);
  return { employee_id, name, email };
}

exports.list = (_req, res) => res.json(userModel.all());

exports.create = (req, res) => res.status(201).json(userModel.create(clean(req.body)));

exports.bulkCreate = (req, res) => {
  const rows = req.body?.users;
  if (!Array.isArray(rows) || !rows.length) throw new HttpError(400, 'Provide a list of users');
  if (rows.length > 2000) throw new HttpError(400, 'Maximum 2000 users per import');
  const created = [];
  const errors = [];
  rows.forEach((raw, i) => {
    try {
      created.push(userModel.create(clean(raw, i + 1)));
    } catch (e) {
      const dup = String(e.code || '').startsWith('SQLITE_CONSTRAINT_UNIQUE');
      errors.push({ row: i + 1, error: dup ? `Row ${i + 1}: employee ID or email already exists` : e.message });
    }
  });
  res.status(created.length ? 201 : 400).json({ created, errors });
};

exports.update = (req, res) => {
  const id = Number(req.params.id);
  if (!userModel.byId(id)) throw new HttpError(404, 'User not found');
  res.json(userModel.update(id, clean(req.body)));
};

exports.remove = (req, res) => {
  if (!userModel.remove(Number(req.params.id))) throw new HttpError(404, 'User not found');
  res.status(204).end();
};
