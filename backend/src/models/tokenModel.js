const { col, oid, ObjectId } = require('../db/client');
const { generateToken } = require('../utils/token');

/** Plain view of a token document (the attempt, if any, is embedded in it). */
const norm = (t) =>
  t && {
    id: String(t._id),
    token: t.token,
    status: t.status,
    expires_at: t.expires_at || null,
    exam_id: String(t.exam_id),
    user_id: String(t.user_id),
    attempt: t.attempt || null,
  };

/** Joins token documents with their users and exams. Tokens whose user or exam is gone are dropped. */
async function load(docs) {
  if (!docs.length) return [];
  const ids = (field) => [...new Map(docs.map((d) => [String(d[field]), d[field]])).values()];
  const [users, exams] = await Promise.all([
    (await col('users')).find({ _id: { $in: ids('user_id') } }).toArray(),
    (await col('exams')).find({ _id: { $in: ids('exam_id') } }, { projection: { questions: 0 } }).toArray(),
  ]);
  const uMap = new Map(users.map((u) => [String(u._id), u]));
  const eMap = new Map(exams.map((e) => [String(e._id), e]));
  return docs
    .map((t) => ({ t, u: uMap.get(String(t.user_id)), e: eMap.get(String(t.exam_id)) }))
    .filter((x) => x.u && x.e);
}

const row = ({ t, u, e }) => ({
  id: String(t._id),
  token: t.token,
  status: t.status,
  created_at: t.created_at,
  expires_at: t.expires_at || null,
  exam_id: String(t.exam_id),
  user_id: String(t.user_id),
  employee_id: u.employee_id,
  user_name: u.name,
  email: u.email,
  exam_title: e.title,
  lob: e.lob,
  started_at: t.attempt?.started_at ?? null,
  deadline_at: t.attempt?.deadline_at ?? null,
});

const byId = async (id) => {
  const _id = oid(id);
  return _id ? norm(await (await col('tokens')).findOne({ _id })) : null;
};

module.exports = {
  load,
  byId,
  byToken: async (token) => norm(await (await col('tokens')).findOne({ token })),

  async list({ examId, status, userId } = {}) {
    const filter = {};
    if (examId) filter.exam_id = oid(examId) || 'none';
    if (userId) filter.user_id = oid(userId) || 'none';
    if (status) filter.status = status;
    const docs = await (await col('tokens')).find(filter).sort({ created_at: -1, _id: -1 }).toArray();
    return (await load(docs)).map(row);
  },

  /** One token per user for the exam; users who already hold an unused/in-progress token are skipped. */
  async createBulk(examId, users, expiresAt) {
    const tokens = await col('tokens');
    const examOid = oid(examId);
    const open = await tokens.find({ exam_id: examOid, status: { $in: ['unused', 'in_progress'] } }, { projection: { user_id: 1 } }).toArray();
    const openIds = new Set(open.map((d) => String(d.user_id)));
    const targets = users.filter((u) => !openIds.has(u.id));
    const skipped = users.filter((u) => openIds.has(u.id));
    if (!targets.length) return { created: [], skipped };

    const createdAt = new Date().toISOString();
    for (let attempt = 0; attempt < 3; attempt++) {
      const docs = targets.map((u) => ({
        _id: new ObjectId(),
        token: generateToken(),
        exam_id: examOid,
        user_id: oid(u.id),
        status: 'unused',
        created_at: createdAt,
        expires_at: expiresAt || null,
      }));
      try {
        await tokens.insertMany(docs);
      } catch (err) {
        if (err.code !== 11000) throw err;
        // A random token collided (astronomically rare). Remove what this attempt inserted and try again.
        await tokens.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
        continue;
      }
      return { created: (await load(docs)).map(row), skipped };
    }
    throw new Error('Could not generate unique tokens');
  },

  /** Marks the attempt as begun. Only the first caller wins; everyone gets the stored attempt back. */
  async start(id, startedAt, deadlineAt) {
    await (await col('tokens')).updateOne(
      { _id: oid(id), status: 'unused' },
      { $set: { status: 'in_progress', attempt: { started_at: startedAt, deadline_at: deadlineAt, submitted_at: null, timed_out: false } } }
    );
    return byId(id);
  },

  /**
   * Stores the graded result in one atomic update. Returns false if the attempt was
   * already submitted (a concurrent submit won), in which case nothing was written.
   */
  async finalize(id, { responses, score, total, percent, passed, timedOut, submittedAt }) {
    const res = await (await col('tokens')).findOneAndUpdate(
      { _id: oid(id), status: 'in_progress' },
      {
        $set: {
          status: 'completed',
          'attempt.submitted_at': submittedAt,
          'attempt.score': score,
          'attempt.total': total,
          'attempt.percent': percent,
          'attempt.passed': !!passed,
          'attempt.timed_out': !!timedOut,
          'attempt.responses': responses.map((r) => ({ question_id: oid(r.questionId), answer_id: r.answerId ? oid(r.answerId) : null, is_correct: !!r.isCorrect })),
        },
      }
    );
    return !!res;
  },

  /** Discards an in-progress attempt so the token can be used again. */
  async reset(id) {
    await (await col('tokens')).updateOne({ _id: oid(id), status: 'in_progress' }, { $set: { status: 'unused' }, $unset: { attempt: '' } });
  },

  async remove(id) {
    const _id = oid(id);
    return _id ? (await (await col('tokens')).deleteOne({ _id })).deletedCount > 0 : false;
  },
};
