const Order = require('../models/Order');

const HOURS = [8, 10, 12, 14, 16, 18];
const LIMIT = 20; // Orders the vans can carry in one two-hour slot.
const IST = 5.5 * 3_600_000;

/** Delivery times for today and the next two days, with what is left of each. */
const listSlots = async () => {
  const today = new Date(Date.now() + IST).toISOString().slice(0, 10);
  const starts = [0, 1, 2].flatMap((day) => HOURS.map((hour) => new Date(Date.parse(`${today}T00:00:00Z`) - IST + day * 86_400_000 + hour * 3_600_000)));
  const open = starts.filter((start) => start - Date.now() > 3_600_000);
  const taken = await Order.aggregate([{ $match: { slot: { $in: open }, status: { $ne: 'Cancelled' } } }, { $group: { _id: '$slot', count: { $sum: 1 } } }]);
  return open.map((start) => ({ start, left: Math.max(0, LIMIT - (taken.find((row) => +row._id === +start)?.count || 0)) }));
};

// shortcut: two orders at the same moment can overfill a slot by one, use a counter like StayNight if vans ever run full.
const slotIsFree = async (when) => (await listSlots()).some(({ start, left }) => +start === +when && left > 0);

module.exports = { listSlots, slotIsFree };
