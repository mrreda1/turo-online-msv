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

exports.list = async (_req, res) => res.json(await userModel.all());

exports.create = async (req, res) => res.status(201).json(await userModel.create(clean(req.body)));

exports.bulkCreate = async (req, res) => {
  const rows = req.body?.users;
  if (!Array.isArray(rows) || !rows.length) throw new HttpError(400, 'Provide a list of users');
  if (rows.length > 2000) throw new HttpError(400, 'Maximum 2000 users per import');

  const existing = await userModel.all();
  const ids = new Set(existing.map((u) => u.employee_id));
  const emails = new Set(existing.map((u) => u.email.toLowerCase()));
  const valid = [];
  const errors = [];
  rows.forEach((raw, i) => {
    try {
      const u = clean(raw, i + 1);
      if (ids.has(u.employee_id) || emails.has(u.email.toLowerCase())) {
        errors.push({ row: i + 1, error: `Row ${i + 1}: employee ID or email already exists` });
        return;
      }
      ids.add(u.employee_id);
      emails.add(u.email.toLowerCase());
      valid.push(u);
    } catch (e) {
      errors.push({ row: i + 1, error: e.message });
    }
  });

  const created = valid.length ? await userModel.createMany(valid) : [];
  res.status(created.length ? 201 : 200).json({ created, errors });
};

exports.update = async (req, res) => {
  const id = req.params.id;
  if (!(await userModel.byId(id))) throw new HttpError(404, 'User not found');
  res.json(await userModel.update(id, clean(req.body)));
};

exports.remove = async (req, res) => {
  if (!(await userModel.remove(req.params.id))) throw new HttpError(404, 'User not found');
  res.status(204).end();
};
