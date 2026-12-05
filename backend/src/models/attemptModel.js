const { col, oid } = require('../db/client');
const { load } = require('./tokenModel');

const SUBMITTED = { 'attempt.submitted_at': { $ne: null } };

const resultRow = ({ t, u, e }) => ({
  id: String(t._id),
  started_at: t.attempt.started_at,
  submitted_at: t.attempt.submitted_at,
  score: t.attempt.score,
  total: t.attempt.total,
  percent: t.attempt.percent,
  passed: !!t.attempt.passed,
  timed_out: !!t.attempt.timed_out,
  employee_id: u.employee_id,
  user_name: u.name,
  email: u.email,
  exam_id: String(e._id),
  exam_title: e.title,
  lob: e.lob,
  pass_percent: e.pass_percent,
  token: t.token,
});

module.exports = {
  /** Results are the submitted attempts embedded in token documents. The result id is the token id. */
  async results({ examId, lob, search } = {}) {
    const filter = { ...SUBMITTED };
    let examIds = null;
    if (lob) examIds = (await (await col('exams')).find({ lob }, { projection: { _id: 1 } }).toArray()).map((e) => e._id);
    if (examId) {
      const one = oid(examId);
      if (!one) return [];
      examIds = examIds ? examIds.filter((x) => String(x) === String(one)) : [one];
    }
    if (examIds) filter.exam_id = { $in: examIds };

    const docs = await (await col('tokens')).find(filter).sort({ 'attempt.submitted_at': -1 }).toArray();
    let rows = (await load(docs)).map(resultRow);
    const q = (search || '').trim().toLowerCase();
    if (q) rows = rows.filter((r) => `${r.user_name} ${r.employee_id} ${r.email}`.toLowerCase().includes(q));
    return rows;
  },

  async detail(id) {
    const _id = oid(id);
    if (!_id) return null;
    const t = await (await col('tokens')).findOne({ _id, ...SUBMITTED });
    if (!t) return null;
    const [loaded] = await load([t]);
    if (!loaded) return null;
    const exam = await (await col('exams')).findOne({ _id: t.exam_id });
    const byQuestion = new Map((t.attempt.responses || []).map((r) => [String(r.question_id), r]));
    const responses = exam.questions
      .filter((q) => byQuestion.has(String(q._id)))
      .map((q) => {
        const r = byQuestion.get(String(q._id));
        const chosen = r.answer_id ? q.answers.find((a) => String(a._id) === String(r.answer_id)) : null;
        const correct = q.answers.find((a) => a.is_correct);
        return { question_id: String(q._id), question: q.text, is_correct: !!r.is_correct, chosen: chosen ? chosen.text : null, correct: correct ? correct.text : null };
      });
    return { ...resultRow(loaded), responses };
  },

  /** Deletes the stored result only; the token stays marked as used. */
  async remove(id) {
    const _id = oid(id);
    if (!_id) return false;
    const r = await (await col('tokens')).updateOne({ _id, ...SUBMITTED }, { $unset: { attempt: '' } });
    return r.modifiedCount > 0;
  },

  /** How often each question was answered correctly (graded attempts only, timed-out ones excluded). */
  async analysis(examId) {
    const _id = oid(examId);
    if (!_id) return [];
    const exam = await (await col('exams')).findOne({ _id });
    if (!exam) return [];
    const tokens = await (await col('tokens'))
      .find({ exam_id: _id, ...SUBMITTED, 'attempt.timed_out': false }, { projection: { 'attempt.responses': 1 } })
      .toArray();
    const tally = new Map(exam.questions.map((q) => [String(q._id), { attempts: 0, correct: 0 }]));
    for (const t of tokens) {
      for (const r of t.attempt.responses || []) {
        const row = tally.get(String(r.question_id));
        if (!row) continue;
        row.attempts += 1;
        if (r.is_correct) row.correct += 1;
      }
    }
    return exam.questions.map((q) => {
      const { attempts, correct } = tally.get(String(q._id));
      return { question_id: String(q._id), text: q.text, attempts, correct, percent: attempts ? Math.round((correct / attempts) * 100) : null };
    });
  },

  async stats() {
    const [exams, users, tokens] = await Promise.all([col('exams'), col('users'), col('tokens')]);
    const [examCount, userCount, unused, inProgress, completed, passed, percents] = await Promise.all([
      exams.countDocuments({}),
      users.countDocuments({}),
      tokens.countDocuments({ status: 'unused' }),
      tokens.countDocuments({ status: 'in_progress' }),
      tokens.countDocuments(SUBMITTED),
      tokens.countDocuments({ 'attempt.passed': true }),
      tokens.find(SUBMITTED, { projection: { 'attempt.percent': 1 } }).toArray(),
    ]);
    const avg = percents.length ? Math.round((percents.reduce((s, t) => s + t.attempt.percent, 0) / percents.length) * 10) / 10 : null;
    return { exams: examCount, users: userCount, tokensUnused: unused, tokensInProgress: inProgress, completed, passed, averagePercent: avg };
  },
};
