const db = require('../db/database');
const { generateToken } = require('../utils/token');

const SELECT = `
  SELECT t.id, t.token, t.status, t.created_at, t.expires_at, t.exam_id, t.user_id,
         u.employee_id, u.name AS user_name, u.email,
         e.title AS exam_title, e.lob
  FROM tokens t
  JOIN users u ON u.id = t.user_id
  JOIN exams e ON e.id = t.exam_id`;

module.exports = {
  byToken: (token) => db.prepare('SELECT * FROM tokens WHERE token = ?').get(token),
  byId: (id) => db.prepare('SELECT * FROM tokens WHERE id = ?').get(id),

  list({ examId, status, userId } = {}) {
    const where = [];
    const params = [];
    if (examId) { where.push('t.exam_id = ?'); params.push(examId); }
    if (status) { where.push('t.status = ?'); params.push(status); }
    if (userId) { where.push('t.user_id = ?'); params.push(userId); }
    return db
      .prepare(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.created_at DESC, t.id DESC`)
      .all(...params);
  },

  /** One token per user for the exam; users with an unused/in-progress token are skipped. */
  createBulk(examId, users, expiresAt) {
    const hasOpen = db.prepare(
      "SELECT 1 FROM tokens WHERE exam_id = ? AND user_id = ? AND status IN ('unused','in_progress')"
    );
    const ins = db.prepare('INSERT INTO tokens (token, exam_id, user_id, expires_at) VALUES (?, ?, ?, ?)');
    const created = [];
    const skipped = [];
    db.transaction(() => {
      for (const u of users) {
        if (hasOpen.get(examId, u.id)) { skipped.push(u); continue; }
        let id;
        for (let tries = 0; tries < 5; tries++) {
          try {
            id = ins.run(generateToken(), examId, u.id, expiresAt || null).lastInsertRowid;
            break;
          } catch (e) {
            if (!String(e.code).startsWith('SQLITE_CONSTRAINT')) throw e;
          }
        }
        created.push(id);
      }
    })();
    const rows = created.map((id) => db.prepare(`${SELECT} WHERE t.id = ?`).get(id));
    return { created: rows, skipped };
  },

  setStatus: (id, status) => db.prepare('UPDATE tokens SET status = ? WHERE id = ?').run(status, id),

  /** Discard an in-progress attempt so the token can be used again. */
  reset(id) {
    db.transaction(() => {
      db.prepare('DELETE FROM attempts WHERE token_id = ? AND submitted_at IS NULL').run(id);
      db.prepare("UPDATE tokens SET status = 'unused' WHERE id = ?").run(id);
    })();
  },

  remove: (id) => db.prepare('DELETE FROM tokens WHERE id = ?').run(id).changes > 0,
};
