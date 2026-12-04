const db = require('../db/database');

const byId = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

module.exports = {
  byId,
  all: () => db.prepare('SELECT * FROM users ORDER BY name COLLATE NOCASE').all(),
  byIds: (ids) => {
    const q = db.prepare('SELECT * FROM users WHERE id = ?');
    return ids.map((id) => q.get(id)).filter(Boolean);
  },
  create({ employee_id, name, email }) {
    const r = db
      .prepare('INSERT INTO users (employee_id, name, email) VALUES (?, ?, ?)')
      .run(employee_id, name, email);
    return byId(r.lastInsertRowid);
  },
  update(id, { employee_id, name, email }) {
    db.prepare('UPDATE users SET employee_id = ?, name = ?, email = ? WHERE id = ?').run(employee_id, name, email, id);
    return byId(id);
  },
  remove: (id) => db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0,
};
