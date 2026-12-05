const HttpError = require('../utils/httpError');
const { formatToken } = require('../utils/token');
const { toCsv } = require('../utils/csv');
const tokenModel = require('../models/tokenModel');
const examModel = require('../models/examModel');
const userModel = require('../models/userModel');

const present = (t) => ({ ...t, display_token: formatToken(t.token) });

function query(req) {
  const s = (v) => (v ? String(v) : undefined);
  return { examId: s(req.query.examId), userId: s(req.query.userId), status: s(req.query.status) };
}

exports.list = async (req, res) => res.json((await tokenModel.list(query(req))).map(present));

/** POST { examId, userIds: number[] | 'all', expiresAt? } */
exports.bulkCreate = async (req, res) => {
  const { examId, userIds, expiresAt } = req.body || {};
  if (!(await examModel.byId(String(examId)))) throw new HttpError(404, 'Exam not found');

  let users;
  if (userIds === 'all') users = await userModel.all();
  else if (Array.isArray(userIds) && userIds.length) users = await userModel.byIds(userIds.map(String));
  else throw new HttpError(400, 'Select at least one user');
  if (!users.length) throw new HttpError(400, 'No matching users');

  let expires = null;
  if (expiresAt) {
    const d = new Date(expiresAt);
    if (Number.isNaN(d.getTime()) || d < new Date()) throw new HttpError(400, 'Expiry must be a future date');
    expires = d.toISOString();
  }

  const { created, skipped } = await tokenModel.createBulk(String(examId), users, expires);
  res.status(201).json({
    created: created.map(present),
    skipped: skipped.map((u) => ({ id: u.id, employee_id: u.employee_id, name: u.name })),
  });
};

exports.exportCsv = async (req, res) => {
  const rows = await tokenModel.list(query(req));
  const csv = toCsv(
    ['Employee ID', 'Name', 'Email', 'Exam', 'LOB', 'Token', 'Status', 'Expires'],
    rows.map((t) => [t.employee_id, t.user_name, t.email, t.exam_title, t.lob, formatToken(t.token), t.status, t.expires_at || ''])
  );
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="tokens.csv"' });
  res.send('\uFEFF' + csv);
};

exports.reset = async (req, res) => {
  const t = await tokenModel.byId(req.params.id);
  if (!t) throw new HttpError(404, 'Token not found');
  if (t.status !== 'in_progress') throw new HttpError(409, 'Only in-progress tokens can be reset');
  await tokenModel.reset(t.id);
  res.json({ ok: true });
};

exports.remove = async (req, res) => {
  const t = await tokenModel.byId(req.params.id);
  if (!t) throw new HttpError(404, 'Token not found');
  if (t.status === 'completed') throw new HttpError(409, 'Used tokens are kept so their results stay linked');
  await tokenModel.remove(t.id);
  res.status(204).end();
};
