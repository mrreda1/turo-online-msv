const { col } = require('../db/client');
const HttpError = require('../utils/httpError');

// Counters live in the database, not in memory: serverless instances do not share memory.

/** Adds one hit to a fixed window and returns the count inside it. */
async function hit(key, windowMs) {
  const rl = await col('rate_limits');
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    const open = await rl.findOneAndUpdate({ _id: key, window_start: { $gte: now - windowMs } }, { $inc: { count: 1 } }, { returnDocument: 'after' });
    if (open) return open.count;
    try {
      // Window expired or never existed: start a fresh one.
      const fresh = await rl.findOneAndUpdate(
        { _id: key },
        { $set: { count: 1, window_start: now, expire_at: new Date(now + windowMs + 3600 * 1000) } },
        { upsert: true, returnDocument: 'after' }
      );
      return fresh.count;
    } catch (err) {
      if (err.code !== 11000) throw err; // two requests created it at once: loop and increment instead
    }
  }
  return 1;
}

async function count(key, windowMs) {
  const rl = await col('rate_limits');
  const doc = await rl.findOne({ _id: key, window_start: { $gte: Date.now() - windowMs } });
  return doc ? doc.count : 0;
}

async function reset(key) {
  await (await col('rate_limits')).deleteOne({ _id: key });
}

function limit({ name, max, windowMs, message }) {
  return async (req, res, next) => {
    const n = await hit(`${name}:${req.ip}`, windowMs);
    if (n > max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      throw new HttpError(429, message || 'Too many requests. Try again shortly.');
    }
    next();
  };
}

module.exports = { hit, count, reset, limit };
