const crypto = require('crypto');
const RateHit = require('../models/RateHit');

/** A rate-limit counter shared by every server instance. Keys are hashed: no IPs or emails are stored. */
class MongoRateStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  id(key) {
    return crypto.createHash('sha256').update(`${this.prefix}:${key}`).digest('hex');
  }

  async increment(key) {
    const _id = this.id(key);
    const now = new Date();
    const fresh = new Date(now.getTime() + this.windowMs);
    // One atomic step: start a new window if the old one has ended, otherwise add one.
    const update = [
      {
        $set: {
          hits: { $cond: [{ $gt: ['$expiresAt', now] }, { $add: ['$hits', 1] }, 1] },
          expiresAt: { $cond: [{ $gt: ['$expiresAt', now] }, '$expiresAt', fresh] },
        },
      },
    ];
    const run = () => RateHit.findOneAndUpdate({ _id }, update, { upsert: true, returnDocument: 'after', updatePipeline: true }).lean();
    let doc;
    try {
      doc = await run();
    } catch (error) {
      if (error.code !== 11000) throw error; // Two first hits at the same moment: the second retries.
      doc = await run();
    }
    return { totalHits: doc.hits, resetTime: doc.expiresAt };
  }

  async decrement(key) {
    await RateHit.updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await RateHit.deleteOne({ _id: this.id(key) });
  }
}

module.exports = MongoRateStore;
