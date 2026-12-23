const User = require('../models/User');
const PointsEntry = require('../models/PointsEntry');

/** Writes a change down. The balance has already moved, so a failure here is logged and never undoes it. */
const record = (user, amount, reason, source) => PointsEntry.create({ user, amount, reason, ...source }).catch((error) => console.error('[points]', error.message));

/** Adds or takes points, never below zero, and records what really changed. */
const changePoints = async (user, amount, reason, source) => {
  if (!amount) return;
  const before = await User.findOneAndUpdate({ _id: user }, [{ $set: { points: { $max: [0, { $add: [{ $ifNull: ['$points', 0] }, amount] }] } } }], { updatePipeline: true, returnDocument: 'before' }).select('points').lean();
  const changed = Math.max(amount, -(before?.points || 0));
  if (before && changed) await record(user, changed, reason, source);
};

module.exports = { changePoints, record };
