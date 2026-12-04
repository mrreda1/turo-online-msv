const config = require('../config');
const HttpError = require('../utils/httpError');
const { normalizeToken } = require('../utils/token');
const { seededShuffle } = require('../utils/shuffle');
const tokenModel = require('../models/tokenModel');
const examModel = require('../models/examModel');
const attemptModel = require('../models/attemptModel');
const userModel = require('../models/userModel');

const GRACE_MS = () => config.submitGraceSeconds * 1000;

function loadUsableToken(raw) {
  const value = normalizeToken(raw);
  if (value.length < 6) throw new HttpError(400, 'Enter your exam token');
  const token = tokenModel.byToken(value);
  if (!token) throw new HttpError(404, 'This token is not valid. Check it and try again.');
  return token;
}

function grade(exam, answersMap, { discard }) {
  const key = examModel.gradingKey(exam.id);
  const responses = [];
  let score = 0;
  for (const [questionId, k] of key) {
    const chosen = discard ? null : Number(answersMap?.[questionId]);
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

function finalizeAttempt(token, exam, attempt, answersMap, now) {
  const timedOut = now.getTime() > new Date(attempt.deadline_at).getTime() + GRACE_MS();
  const graded = grade(exam, answersMap, { discard: timedOut });
  attemptModel.finalize(attempt, { ...graded, timedOut, submittedAt: now.toISOString() });
  return buildResult(exam, graded, timedOut);
}

/** POST /api/exam/start  { token } — validates the token, starts (or resumes) the attempt. */
exports.start = (req, res) => {
  const token = loadUsableToken(req.body?.token);
  if (token.status === 'completed') throw new HttpError(409, 'This token has already been used.');
  if (token.expires_at && new Date(token.expires_at) < new Date()) throw new HttpError(410, 'This token has expired.');

  const exam = examModel.byId(token.exam_id);
  if (!exam || !exam.is_active) throw new HttpError(403, 'This exam is not available right now.');

  const now = new Date();
  let attempt = attemptModel.byTokenId(token.id);

  if (attempt && !attempt.submitted_at) {
    // Resume — but if the clock already ran out, close it out with whatever was never submitted.
    if (now.getTime() > new Date(attempt.deadline_at).getTime()) {
      const result = finalizeAttempt(token, exam, attempt, {}, now);
      return res.json({ finished: true, result });
    }
  } else if (!attempt) {
    const deadline = new Date(now.getTime() + exam.duration_minutes * 60000);
    attempt = attemptModel.start(token, now.toISOString(), deadline.toISOString());
  }

  const user = userModel.byId(token.user_id);
  const questions = seededShuffle(examModel.forTaker(exam.id), attempt.id).map((q, i) => ({
    id: q.id,
    text: q.text,
    answers: seededShuffle(q.answers, attempt.id * 1000 + i),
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
exports.submit = (req, res) => {
  const token = loadUsableToken(req.body?.token);
  if (token.status === 'completed') throw new HttpError(409, 'This exam has already been submitted.');
  const attempt = attemptModel.byTokenId(token.id);
  if (!attempt) throw new HttpError(400, 'This exam has not been started.');

  const answers = req.body?.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new HttpError(400, 'Answers are required');
  }
  const exam = examModel.byId(token.exam_id);
  res.json({ result: finalizeAttempt(token, exam, attempt, answers, new Date()) });
};
