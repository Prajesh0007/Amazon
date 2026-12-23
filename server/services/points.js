const User = require('../models/User');
const PointsEntry = require('../models/PointsEntry');

/** Adds or takes points and writes it down. Taking back points that were already spent leaves the balance below zero until new ones cover it. */
const changePoints = async (user, amount, reason, source) => {
  if (!amount) return;
  await User.updateOne({ _id: user }, { $inc: { points: amount } });
  await PointsEntry.create({ user, amount, reason, ...source }).catch((error) => console.error('[points]', error.message));
};

module.exports = { changePoints };
