const db = require('../db/database');

function insertQuestions(examId, questions) {
  const insQ = db.prepare('INSERT INTO questions (exam_id, text, position) VALUES (?, ?, ?)');
  const insA = db.prepare('INSERT INTO answers (question_id, text, is_correct, position) VALUES (?, ?, ?, ?)');
  questions.forEach((q, qi) => {
    const qid = insQ.run(examId, q.text, qi).lastInsertRowid;
    q.answers.forEach((a, ai) => insA.run(qid, a.text, a.is_correct ? 1 : 0, ai));
  });
}

const hasAttempts = (examId) =>
  !!db.prepare('SELECT 1 FROM attempts WHERE exam_id = ? LIMIT 1').get(examId);

function getFull(examId) {
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
  if (!exam) return null;
  const questions = db.prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY position, id').all(examId);
  const answers = db
    .prepare(
      `SELECT a.* FROM answers a JOIN questions q ON q.id = a.question_id
       WHERE q.exam_id = ? ORDER BY a.position, a.id`
    )
    .all(examId);
  exam.questions = questions.map((q) => ({
    ...q,
    answers: answers.filter((a) => a.question_id === q.id).map((a) => ({ ...a, is_correct: !!a.is_correct })),
  }));
  exam.has_attempts = hasAttempts(examId);
  return exam;
}

module.exports = {
  hasAttempts,
  getFull,
  byId: (id) => db.prepare('SELECT * FROM exams WHERE id = ?').get(id),

  list: () =>
    db
      .prepare(
        `SELECT e.*,
           (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
           (SELECT COUNT(*) FROM tokens t WHERE t.exam_id = e.id) AS token_count,
           (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id AND a.submitted_at IS NOT NULL) AS completed_count
         FROM exams e ORDER BY e.created_at DESC, e.id DESC`
      )
      .all(),

  create(meta, questions) {
    return db.transaction(() => {
      const r = db
        .prepare(
          `INSERT INTO exams (lob, title, duration_minutes, pass_percent, show_correct_answers, is_active)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(meta.lob, meta.title, meta.duration_minutes, meta.pass_percent, meta.show_correct_answers ? 1 : 0, meta.is_active ? 1 : 0);
      insertQuestions(r.lastInsertRowid, questions);
      return r.lastInsertRowid;
    })();
  },

  update(id, meta, questions) {
    db.transaction(() => {
      db.prepare(
        `UPDATE exams SET lob = ?, title = ?, duration_minutes = ?, pass_percent = ?,
         show_correct_answers = ?, is_active = ? WHERE id = ?`
      ).run(meta.lob, meta.title, meta.duration_minutes, meta.pass_percent, meta.show_correct_answers ? 1 : 0, meta.is_active ? 1 : 0, id);
      if (questions) {
        db.prepare('DELETE FROM questions WHERE exam_id = ?').run(id);
        insertQuestions(id, questions);
      }
    })();
  },

  remove: (id) => db.prepare('DELETE FROM exams WHERE id = ?').run(id).changes > 0,

  /** Questions + options for the examinee. Never includes is_correct. */
  forTaker(examId) {
    const questions = db.prepare('SELECT id, text FROM questions WHERE exam_id = ? ORDER BY position, id').all(examId);
    const answers = db
      .prepare(
        `SELECT a.id, a.question_id, a.text FROM answers a JOIN questions q ON q.id = a.question_id
         WHERE q.exam_id = ? ORDER BY a.position, a.id`
      )
      .all(examId);
    return questions.map((q) => ({
      id: q.id,
      text: q.text,
      answers: answers.filter((a) => a.question_id === q.id).map((a) => ({ id: a.id, text: a.text })),
    }));
  },

  /** Grading key: questionId -> { correctId, correctText, validIds:Set, text } */
  gradingKey(examId) {
    const rows = db
      .prepare(
        `SELECT q.id AS qid, q.text AS qtext, a.id AS aid, a.text AS atext, a.is_correct
         FROM questions q JOIN answers a ON a.question_id = q.id
         WHERE q.exam_id = ? ORDER BY q.position, q.id, a.position, a.id`
      )
      .all(examId);
    const key = new Map();
    for (const r of rows) {
      if (!key.has(r.qid)) key.set(r.qid, { text: r.qtext, correctId: null, correctText: null, validIds: new Set() });
      const k = key.get(r.qid);
      k.validIds.add(r.aid);
      if (r.is_correct) {
        k.correctId = r.aid;
        k.correctText = r.atext;
      }
    }
    return key;
  },
};
