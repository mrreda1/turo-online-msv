const db = require('../db/database');

const RESULT_SELECT = `
  SELECT a.id, a.started_at, a.submitted_at, a.score, a.total, a.percent, a.passed, a.timed_out,
         u.employee_id, u.name AS user_name, u.email,
         e.id AS exam_id, e.title AS exam_title, e.lob, e.pass_percent,
         t.token
  FROM attempts a
  JOIN users u ON u.id = a.user_id
  JOIN exams e ON e.id = a.exam_id
  JOIN tokens t ON t.id = a.token_id`;

module.exports = {
  byTokenId: (tokenId) => db.prepare('SELECT * FROM attempts WHERE token_id = ?').get(tokenId),

  start(token, startedAt, deadlineAt) {
    return db.transaction(() => {
      const r = db
        .prepare('INSERT INTO attempts (token_id, exam_id, user_id, started_at, deadline_at) VALUES (?, ?, ?, ?, ?)')
        .run(token.id, token.exam_id, token.user_id, startedAt, deadlineAt);
      db.prepare("UPDATE tokens SET status = 'in_progress' WHERE id = ?").run(token.id);
      return db.prepare('SELECT * FROM attempts WHERE id = ?').get(r.lastInsertRowid);
    })();
  },

  /** Store the graded result and mark the token completed, atomically. */
  finalize(attempt, { responses, score, total, percent, passed, timedOut, submittedAt }) {
    db.transaction(() => {
      const ins = db.prepare(
        'INSERT OR REPLACE INTO attempt_responses (attempt_id, question_id, answer_id, is_correct) VALUES (?, ?, ?, ?)'
      );
      for (const r of responses) ins.run(attempt.id, r.questionId, r.answerId, r.isCorrect ? 1 : 0);
      db.prepare(
        `UPDATE attempts SET submitted_at = ?, score = ?, total = ?, percent = ?, passed = ?, timed_out = ? WHERE id = ?`
      ).run(submittedAt, score, total, percent, passed ? 1 : 0, timedOut ? 1 : 0, attempt.id);
      db.prepare("UPDATE tokens SET status = 'completed' WHERE id = ?").run(attempt.token_id);
    })();
  },

  results({ examId, lob, search } = {}) {
    const where = ['a.submitted_at IS NOT NULL'];
    const params = [];
    if (examId) { where.push('e.id = ?'); params.push(examId); }
    if (lob) { where.push('e.lob = ?'); params.push(lob); }
    if (search) {
      where.push('(u.name LIKE ? OR u.employee_id LIKE ? OR u.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    return db.prepare(`${RESULT_SELECT} WHERE ${where.join(' AND ')} ORDER BY a.submitted_at DESC`).all(...params);
  },

  detail(id) {
    const attempt = db.prepare(`${RESULT_SELECT} WHERE a.id = ?`).get(id);
    if (!attempt) return null;
    attempt.responses = db
      .prepare(
        `SELECT q.id AS question_id, q.text AS question, r.is_correct,
                chosen.text AS chosen, correct.text AS correct
         FROM attempt_responses r
         JOIN questions q ON q.id = r.question_id
         LEFT JOIN answers chosen ON chosen.id = r.answer_id
         LEFT JOIN answers correct ON correct.question_id = q.id AND correct.is_correct = 1
         WHERE r.attempt_id = ? ORDER BY q.position, q.id`
      )
      .all(id)
      .map((r) => ({ ...r, is_correct: !!r.is_correct }));
    return attempt;
  },

  remove: (id) => db.prepare('DELETE FROM attempts WHERE id = ?').run(id).changes > 0,

  stats() {
    const one = (sql) => db.prepare(sql).get().n;
    const avg = db.prepare('SELECT ROUND(AVG(percent), 1) AS n FROM attempts WHERE submitted_at IS NOT NULL').get().n;
    return {
      exams: one('SELECT COUNT(*) AS n FROM exams'),
      users: one('SELECT COUNT(*) AS n FROM users'),
      tokensUnused: one("SELECT COUNT(*) AS n FROM tokens WHERE status = 'unused'"),
      tokensInProgress: one("SELECT COUNT(*) AS n FROM tokens WHERE status = 'in_progress'"),
      completed: one('SELECT COUNT(*) AS n FROM attempts WHERE submitted_at IS NOT NULL'),
      passed: one('SELECT COUNT(*) AS n FROM attempts WHERE passed = 1'),
      averagePercent: avg,
    };
  },
};
