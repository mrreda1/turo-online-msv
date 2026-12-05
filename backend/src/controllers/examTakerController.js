const config = require('../config');
const HttpError = require('../utils/httpError');
const { normalizeToken } = require('../utils/token');
const { seededShuffle, hashSeed } = require('../utils/shuffle');
const rateLimit = require('../middleware/rateLimit');
const tokenModel = require('../models/tokenModel');
const examModel = require('../models/examModel');
const userModel = require('../models/userModel');

const GRACE_MS = () => config.submitGraceSeconds * 1000;
const BAD_TOKEN_MAX = 25;                 // wrong tokens allowed per IP...
const BAD_TOKEN_WINDOW = 10 * 60 * 1000;  // ...in this window

async function loadToken(req) {
  const badKey = `badtoken:${req.ip}`;
  if ((await rateLimit.count(badKey, BAD_TOKEN_WINDOW)) >= BAD_TOKEN_MAX) {
    throw new HttpError(429, 'Too many wrong tokens. Wait a few minutes and try again.');
  }
  const value = normalizeToken(req.body?.token);
  if (value.length < 6) throw new HttpError(400, 'Enter your exam token');
  const token = await tokenModel.byToken(value);
  if (!token) {
    await rateLimit.hit(badKey, BAD_TOKEN_WINDOW);
    throw new HttpError(404, 'This token is not valid. Check it and try again.');
  }
  return token;
}

const isUsed = (token) => token.status === 'completed' || !!token.attempt?.submitted_at;

async function loadStartable(req) {
  const token = await loadToken(req);
  if (isUsed(token)) throw new HttpError(409, 'This token has already been used.');
  if (token.expires_at && new Date(token.expires_at) < new Date()) throw new HttpError(410, 'This token has expired.');
  const exam = await examModel.byId(token.exam_id);
  if (!exam || !exam.is_active) throw new HttpError(403, 'This exam is not available right now.');
  return { token, exam };
}

async function grade(exam, answersMap, { discard }) {
  const key = await examModel.gradingKey(exam.id);
  const responses = [];
  let score = 0;
  for (const [questionId, k] of key) {
    const chosen = discard ? null : String(answersMap?.[questionId] ?? '');
    const answerId = chosen && k.validIds.has(chosen) ? chosen : null;
    const isCorrect = answerId !== null && answerId === k.correctId;
    if (isCorrect) score++;
    responses.push({ questionId, answerId, isCorrect, text: k.text, correctText: k.correctText });
  }
  const total = key.size;
  const percent = total ? Math.round((score / total) * 1000) / 10 : 0;
  return { responses, score, total, percent, passed: percent >= exam.pass_percent };
}

function buildResult(exam, graded, timedOut) {
  return {
    score: graded.score,
    total: graded.total,
    percent: graded.percent,
    passPercent: exam.pass_percent,
    passed: graded.passed,
    timedOut,
    review: graded.responses.map((r) => ({
      questionId: r.questionId,
      question: r.text,
      isCorrect: r.isCorrect,
      answered: r.answerId !== null,
      ...(exam.show_correct_answers ? { correctAnswer: r.correctText } : {}),
    })),
  };
}

async function finalizeAttempt(exam, token, answersMap, now) {
  const timedOut = now.getTime() > new Date(token.attempt.deadline_at).getTime() + GRACE_MS();
  const graded = await grade(exam, answersMap, { discard: timedOut });
  const stored = await tokenModel.finalize(token.id, { ...graded, timedOut, submittedAt: now.toISOString() });
  if (!stored) throw new HttpError(409, 'This exam has already been submitted.');
  return buildResult(exam, graded, timedOut);
}

/** POST /api/exam/lookup  { token } — describes the exam; does not start the timer. */
exports.lookup = async (req, res) => {
  const { token, exam } = await loadStartable(req);
  const attempt = token.attempt;
  const [user, questionCount] = await Promise.all([userModel.byId(token.user_id), examModel.questionCount(exam.id)]);
  const inProgress = !!attempt && !attempt.submitted_at;
  res.json({
    examinee: { name: user.name, employeeId: user.employee_id },
    exam: { title: exam.title, lob: exam.lob, durationMinutes: exam.duration_minutes, questionCount, passPercent: exam.pass_percent },
    inProgress,
    remainingSeconds: inProgress ? Math.max(0, Math.floor((new Date(attempt.deadline_at) - Date.now()) / 1000)) : null,
  });
};

/** POST /api/exam/start  { token } — validates the token, starts (or resumes) the attempt. */
exports.start = async (req, res) => {
  let { token, exam } = await loadStartable(req);
  const now = new Date();

  if (token.attempt && !token.attempt.submitted_at) {
    // Resume — but if the clock already ran out, close it out with whatever was never submitted.
    if (now.getTime() > new Date(token.attempt.deadline_at).getTime()) {
      const result = await finalizeAttempt(exam, token, {}, now);
      return res.json({ finished: true, result });
    }
  } else if (!token.attempt) {
    const deadline = new Date(now.getTime() + exam.duration_minutes * 60000);
    token = await tokenModel.start(token.id, now.toISOString(), deadline.toISOString());
  }
  const attempt = token.attempt;

  const [user, taker] = await Promise.all([userModel.byId(token.user_id), examModel.forTaker(exam.id)]);
  const seed = hashSeed(`${token.id}:${attempt.started_at}`);
  const questions = seededShuffle(taker, seed).map((q, i) => ({
    id: q.id,
    text: q.text,
    answers: seededShuffle(q.answers, seed + i + 1),
  }));

  res.json({
    finished: false,
    examinee: { name: user.name, employeeId: user.employee_id },
    exam: { id: exam.id, title: exam.title, lob: exam.lob, durationMinutes: exam.duration_minutes },
    remainingSeconds: Math.max(0, Math.floor((new Date(attempt.deadline_at) - now) / 1000)),
    questions,
  });
};

/** POST /api/exam/submit  { token, answers: { [questionId]: answerId } } */
exports.submit = async (req, res) => {
  const token = await loadToken(req);
  if (isUsed(token)) throw new HttpError(409, 'This exam has already been submitted.');
  if (!token.attempt) throw new HttpError(400, 'This exam has not been started.');

  const answers = req.body?.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new HttpError(400, 'Answers are required');
  const exam = await examModel.byId(token.exam_id);
  res.json({ result: await finalizeAttempt(exam, token, answers, new Date()) });
};
