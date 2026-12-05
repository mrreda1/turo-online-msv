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

exports.list = async (_req, res) => res.json({ exams: await examModel.list(), lobs: config.lobs });

exports.get = async (req, res) => {
  const exam = await examModel.getFull(req.params.id);
  if (!exam) throw new HttpError(404, 'Exam not found');
  res.json(exam);
};

exports.create = async (req, res) => {
  const meta = cleanMeta(req.body);
  const questions = normalizeQuestions(req.body.questions);
  const id = await examModel.create(meta, questions);
  res.status(201).json(await examModel.getFull(id));
};

exports.update = async (req, res) => {
  const id = req.params.id;
  if (!(await examModel.byId(id))) throw new HttpError(404, 'Exam not found');
  const meta = cleanMeta(req.body);
  let questions = null;
  if (req.body.questions !== undefined) {
    if (await examModel.hasAttempts(id)) {
      throw new HttpError(409, 'Questions are locked because this exam already has attempts. Create a new exam instead.');
    }
    questions = normalizeQuestions(req.body.questions);
  }
  await examModel.update(id, meta, questions);
  res.json(await examModel.getFull(id));
};

exports.remove = async (req, res) => {
  const id = req.params.id;
  if (!(await examModel.byId(id))) throw new HttpError(404, 'Exam not found');
  if ((await examModel.hasAttempts(id)) && req.query.force !== 'true') {
    throw new HttpError(409, 'This exam has results. Deleting it also deletes those results.');
  }
  await examModel.remove(id);
  res.status(204).end();
};
