const { col, oid } = require('../db/client');

const out = (d) => d && { id: String(d._id), employee_id: d.employee_id, name: d.name, email: d.email, created_at: d.created_at };
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

const byId = async (id) => {
  const _id = oid(id);
  return _id ? out(await (await col('users')).findOne({ _id })) : null;
};

const toDoc = ({ employee_id, name, email }) => ({ employee_id, name, email, email_lower: email.toLowerCase(), created_at: new Date().toISOString() });

module.exports = {
  byId,

  async all() {
    return (await (await col('users')).find({}).toArray()).map(out).sort(byName);
  },

  async byIds(ids) {
    const _ids = ids.map(oid).filter(Boolean);
    if (!_ids.length) return [];
    return (await (await col('users')).find({ _id: { $in: _ids } }).toArray()).map(out).sort(byName);
  },

  async create(data) {
    const doc = toDoc(data);
    await (await col('users')).insertOne(doc);
    return out(doc);
  },

  /** Callers pre-check duplicates; the unique indexes are the safety net. */
  async createMany(rows) {
    const docs = rows.map(toDoc);
    await (await col('users')).insertMany(docs);
    return docs.map(out);
  },

  async update(id, data) {
    const _id = oid(id);
    const { employee_id, name, email } = data;
    await (await col('users')).updateOne({ _id }, { $set: { employee_id, name, email, email_lower: email.toLowerCase() } });
    return byId(id);
  },

  /** Removes the user and their tokens (attempts live inside the tokens). */
  async remove(id) {
    const _id = oid(id);
    if (!_id) return false;
    await (await col('tokens')).deleteMany({ user_id: _id });
    return (await (await col('users')).deleteOne({ _id })).deletedCount > 0;
  },
};
