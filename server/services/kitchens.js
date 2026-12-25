const Business = require('../models/Business');

const hourIn = (time) => new Date(+time + 5.5 * 3_600_000).getUTCHours();
const clock = (hour) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`;

/** Why a kitchen cannot cook these dishes at that time, or nothing if all of them can. */
const closedKitchen = async (lines, time) => {
  const ids = lines.filter((line) => line.serviceType === 'Food' && line.business).map((line) => line.business);
  if (!ids.length) return undefined;
  const away = await Business.findOne({ _id: { $in: ids }, $or: [{ closed: true }, { paused: true }, { review: { $exists: true } }] }).select('name').lean();
  if (away) return `${away.name} is not taking orders right now.`;
  const hour = hourIn(time);
  const shut = await Business.findOne({ _id: { $in: ids }, 'hours.opens': { $exists: true }, $or: [{ 'hours.opens': { $gt: hour } }, { 'hours.closes': { $lte: hour } }] }).select('name hours').lean();
  return shut ? `${shut.name} cooks from ${clock(shut.hours.opens)} to ${clock(shut.hours.closes)}. Choose a delivery time in between.` : undefined;
};

module.exports = { closedKitchen };
