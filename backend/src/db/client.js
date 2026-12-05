const { MongoClient, ObjectId } = require('mongodb');
const config = require('../config');

// The client and index check are cached on globalThis so warm serverless invocations
// (and dev-server reloads) reuse one connection pool instead of reconnecting per request.
const g = globalThis;

function connect() {
  if (!g.__examMongoClient) {
    const client = new MongoClient(config.mongoUri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000, appName: 'exam-platform' });
    g.__examMongoClient = client.connect().then(() => client).catch((err) => {
      g.__examMongoClient = null; // retry on the next request
      throw err;
    });
  }
  return g.__examMongoClient;
}

async function ensureIndexes(db) {
  await Promise.all([
    db.collection('users').createIndex({ employee_id: 1 }, { unique: true }),
    db.collection('users').createIndex({ email_lower: 1 }, { unique: true }),
    db.collection('tokens').createIndex({ token: 1 }, { unique: true }),
    db.collection('tokens').createIndex({ exam_id: 1, status: 1 }),
    db.collection('tokens').createIndex({ user_id: 1 }),
    db.collection('tokens').createIndex({ 'attempt.submitted_at': 1 }, { sparse: true }),
  ]);
  // Self-cleaning rate-limit counters on Atlas. Some MongoDB-compatible servers lack TTL indexes, so this one is optional.
  await db.collection('rate_limits').createIndex({ expire_at: 1 }, { expireAfterSeconds: 0 }).catch(() => {});
}

async function db() {
  const client = await connect();
  const database = client.db(config.mongoDb);
  if (!g.__examIndexes) {
    g.__examIndexes = ensureIndexes(database).catch((err) => {
      g.__examIndexes = null;
      throw err;
    });
  }
  await g.__examIndexes;
  return database;
}

/** Parses a 24-hex id string; returns null for anything else (so bad ids become 404s, not 500s). */
const oid = (value) => (typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value) ? new ObjectId(value) : null);

module.exports = {
  ObjectId,
  oid,
  col: async (name) => (await db()).collection(name),
  ping: async () => (await db()).command({ ping: 1 }),
  async close() {
    if (g.__examMongoClient) (await g.__examMongoClient).close();
    g.__examMongoClient = null;
    g.__examIndexes = null;
  },
};
