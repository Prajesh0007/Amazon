const Turn = require('../models/Turn');
const atomically = require('./atomically');

/**
 * Like atomically, but whoever names the same thing waits for the others. Counting and then saving is safe in here:
 * two people cannot both see the last free place. MongoDB runs the later one again, from the start, on what is true by then.
 */
module.exports = async (names, work) => {
  for (let tries = 1; ; tries += 1) {
    try {
      return await atomically(async (session) => {
        for (const _id of [...names].sort()) await Turn.updateOne({ _id }, { $inc: { n: 1 }, $set: { until: new Date(Date.now() + 86_400_000) } }, { upsert: true, session });
        await work(session);
      });
    } catch (error) {
      // Two people making the row for the first time. It is there now.
      if (!(error.code === 11000 && /\.turns /.test(error.message) && tries < 5)) throw error;
    }
  }
};
