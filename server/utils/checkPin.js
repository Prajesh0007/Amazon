const AppError = require('./AppError');

/** Compares a PIN. The try is counted first, so many guesses at once still count as many. */
module.exports = async (Model, { _id, pin }, given, { wrong, spent }) => {
  if (!(await Model.updateOne({ _id, pinMisses: { $not: { $gte: 5 } } }, { $inc: { pinMisses: 1 } })).modifiedCount) throw new AppError(409, spent);
  if (given !== pin) throw new AppError(400, wrong);
};
