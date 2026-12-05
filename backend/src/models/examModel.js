const { col, oid, ObjectId } = require('../db/client');

const meta = (e) => ({
  id: String(e._id),
  lob: e.lob,
  title: e.title,
  duration_minutes: e.duration_minutes,
  pass_percent: e.pass_percent,
  show_correct_answers: !!e.show_correct_answers,
  is_active: !!e.is_active,
  created_at: e.created_at,
});

/** Questions and answers are embedded in the exam document, each with its own id. */
const buildQuestions = (questions) =>
  questions.map((q) => ({
    _id: new ObjectId(),
    text: q.text,
    answers: q.answers.map((a) => ({ _id: new ObjectId(), text: a.text, is_correct: !!a.is_correct })),
  }));

const metaFields = (m) => ({
  lob: m.lob,
  title: m.title,
  duration_minutes: m.duration_minutes,
  pass_percent: m.pass_percent,
  show_correct_answers: !!m.show_correct_answers,
  is_active: !!m.is_active,
});

async function getDoc(id) {
  const _id = oid(id);
  if (!_id) return null;
  return (await col('exams')).findOne({ _id });
}

async function hasAttempts(examId) {
  const _id = oid(examId);
  if (!_id) return false;
  return (await (await col('tokens')).countDocuments({ exam_id: _id, attempt: { $exists: true } }, { limit: 1 })) > 0;
}

module.exports = {
  hasAttempts,

  async byId(id) {
    const d = await getDoc(id);
    return d && meta(d);
  },

  async findByTitle(title, lob) {
    const d = await (await col('exams')).findOne({ title, lob }, { projection: { _id: 1 } });
    return d && String(d._id);
  },

  async questionCount(id) {
    const d = await getDoc(id);
    return d ? d.questions.length : 0;
  },

  async getFull(id) {
    const d = await getDoc(id);
    if (!d) return null;
    return {
      ...meta(d),
      has_attempts: await hasAttempts(id),
      questions: d.questions.map((q) => ({
        id: String(q._id),
        text: q.text,
        answers: q.answers.map((a) => ({ id: String(a._id), text: a.text, is_correct: !!a.is_correct })),
      })),
    };
  },

  async list() {
    const [exams, tokens] = await Promise.all([
      (await col('exams')).find({}).toArray(),
      (await col('tokens')).find({}, { projection: { exam_id: 1, 'attempt.submitted_at': 1 } }).toArray(),
    ]);
    const tally = new Map();
    for (const t of tokens) {
      const k = String(t.exam_id);
      const row = tally.get(k) || { tokens: 0, completed: 0 };
      row.tokens += 1;
      if (t.attempt?.submitted_at) row.completed += 1;
      tally.set(k, row);
    }
    return exams
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((e) => ({
        ...meta(e),
        question_count: e.questions.length,
        token_count: tally.get(String(e._id))?.tokens || 0,
        completed_count: tally.get(String(e._id))?.completed || 0,
      }));
  },

  async create(m, questions) {
    const doc = { ...metaFields(m), created_at: new Date().toISOString(), questions: buildQuestions(questions) };
    await (await col('exams')).insertOne(doc);
    return String(doc._id);
  },

  async update(id, m, questions) {
    const $set = metaFields(m);
    if (questions) $set.questions = buildQuestions(questions);
    await (await col('exams')).updateOne({ _id: oid(id) }, { $set });
  },

  /** Deletes the exam and every token (with its attempt) issued for it. */
  async remove(id) {
    const _id = oid(id);
    if (!_id) return false;
    await (await col('tokens')).deleteMany({ exam_id: _id });
    return (await (await col('exams')).deleteOne({ _id })).deletedCount > 0;
  },

  /** Questions + options for the examinee. Never includes is_correct. */
  async forTaker(id) {
    const d = await getDoc(id);
    return d.questions.map((q) => ({
      id: String(q._id),
      text: q.text,
      answers: q.answers.map((a) => ({ id: String(a._id), text: a.text })),
    }));
  },

  /** Grading key: questionId -> { text, correctId, correctText, validIds:Set } (all ids as strings). */
  async gradingKey(id) {
    const d = await getDoc(id);
    const key = new Map();
    for (const q of d.questions) {
      const correct = q.answers.find((a) => a.is_correct);
      key.set(String(q._id), {
        text: q.text,
        correctId: correct ? String(correct._id) : null,
        correctText: correct ? correct.text : null,
        validIds: new Set(q.answers.map((a) => String(a._id))),
      });
    }
    return key;
  },
};
