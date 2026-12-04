const config = require('../config');
const HttpError = require('../utils/httpError');
const { normalizeQuestions } = require('../utils/questions');
const examModel = require('../models/examModel');

function cleanMeta(body) {
  const title = String(body?.title ?? '').trim();
  const lob = String(body?.lob ?? '');
  const duration = Number(body?.duration_minutes);
  const pass = body?.pass_percent === undefined ? 80 : Number(body.pass_percent);
  if (!title) throw new HttpError(400, 'Exam title is required');
  if (!config.lobs.includes(lob)) throw new HttpError(400, `LOB must be one of: ${config.lobs.join(', ')}`);
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
    throw new HttpError(400, 'Duration must be a whole number of minutes (1-600)');
  }
  if (!Number.isInteger(pass) || pass < 0 || pass > 100) throw new HttpError(400, 'Pass mark must be 0-100');
  return {
    title,
    lob,
    duration_minutes: duration,
    pass_percent: pass,
    show_correct_answers: !!body.show_correct_answers,
    is_active: body.is_active === undefined ? true : !!body.is_active,
  };
}

exports.list = (_req, res) => res.json({ exams: examModel.list(), lobs: config.lobs });

exports.get = (req, res) => {
  const exam = examModel.getFull(Number(req.params.id));
  if (!exam) throw new HttpError(404, 'Exam not found');
  res.json(exam);
};

exports.create = (req, res) => {
  const meta = cleanMeta(req.body);
  const questions = normalizeQuestions(req.body.questions);
  const id = examModel.create(meta, questions);
  res.status(201).json(examModel.getFull(id));
};

exports.update = (req, res) => {
  const id = Number(req.params.id);
  if (!examModel.byId(id)) throw new HttpError(404, 'Exam not found');
  const meta = cleanMeta(req.body);
  let questions = null;
  if (req.body.questions !== undefined) {
    if (examModel.hasAttempts(id)) {
      throw new HttpError(409, 'Questions are locked because this exam already has attempts. Create a new exam instead.');
    }
    questions = normalizeQuestions(req.body.questions);
  }
  examModel.update(id, meta, questions);
  res.json(examModel.getFull(id));
};

exports.remove = (req, res) => {
  const id = Number(req.params.id);
  if (!examModel.byId(id)) throw new HttpError(404, 'Exam not found');
  if (examModel.hasAttempts(id) && req.query.force !== 'true') {
    throw new HttpError(409, 'This exam has results. Deleting it also deletes those results.');
  }
  examModel.remove(id);
  res.status(204).end();
};