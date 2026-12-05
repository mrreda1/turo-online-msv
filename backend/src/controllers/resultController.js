const HttpError = require('../utils/httpError');
const { toCsv } = require('../utils/csv');
const attemptModel = require('../models/attemptModel');

const filters = (req) => ({
  examId: req.query.examId ? String(req.query.examId) : undefined,
  lob: req.query.lob || undefined,
  search: (req.query.search || '').trim() || undefined,
});

exports.list = async (req, res) => res.json(await attemptModel.results(filters(req)));

exports.detail = async (req, res) => {
  const d = await attemptModel.detail(req.params.id);
  if (!d) throw new HttpError(404, 'Result not found');
  res.json(d);
};

exports.analysis = async (req, res) => {
  const examId = String(req.query.examId || '');
  if (!examId) throw new HttpError(400, 'examId is required');
  res.json(await attemptModel.analysis(examId));
};

exports.exportCsv = async (req, res) => {
  const rows = await attemptModel.results(filters(req));
  const csv = toCsv(
    ['Employee ID', 'Name', 'Email', 'Exam', 'LOB', 'Score', 'Total', 'Percent', 'Result', 'Timed out', 'Started', 'Submitted'],
    rows.map((r) => [r.employee_id, r.user_name, r.email, r.exam_title, r.lob, r.score, r.total, r.percent,
      r.passed ? 'Pass' : 'Fail', r.timed_out ? 'Yes' : 'No', r.started_at, r.submitted_at])
  );
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="results.csv"' });
  res.send('\uFEFF' + csv);
};

exports.remove = async (req, res) => {
  if (!(await attemptModel.remove(req.params.id))) throw new HttpError(404, 'Result not found');
  res.status(204).end();
};

exports.stats = async (_req, res) => res.json(await attemptModel.stats());
