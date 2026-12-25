const mongoose = require('mongoose');
const Setting = require('../models/Setting');

/*
 * Food, rides and groceries cost a little more when many people want them at once, and groceries less when it is quiet.
 * Medicine, shopping, stays and home help keep the price that was set for them.
 */
// shortcut: "traffic" is the usual rush of an Indian city by the hour, not a live feed. That needs a paid map service.
const HOURS = {
  Food: [[12, 14, 0.08, 'Lunch rush'], [19, 22, 0.1, 'Dinner rush']],
  Grocery: [[10, 16, -0.05, 'Quiet hours'], [18, 21, 0.05, 'Evening rush']],
  Ride: [[8, 11, 0.2, 'Morning traffic'], [17, 21, 0.25, 'Evening traffic'], [23, 24, 0.15, 'Night ride'], [0, 5, 0.15, 'Night ride']],
};
const MOST = { Food: 0.25, Grocery: 0.1, Ride: 0.5 };
const POPULAR = { Food: 0.04, Grocery: 0.03 };
const WINDOW = 10 * 60_000;
const SELLS_WELL = 10; // Sold in the last week.

/** What was counted for these ten minutes. `on` is false in tests that are not about prices. */
const state = { on: true, window: 0, busy: {}, popular: new Set() };

/** Counts who is waiting and who is working. */
async function count() {
  const [Order, Booking, Captain] = ['Order', 'Booking', 'Captain'].map((name) => mongoose.model(name));
  const since = new Date(Date.now() - 7 * 86_400_000);
  const [meals, rides, riders, drivers, top] = await Promise.all([
    Order.countDocuments({ status: { $in: ['Placed', 'Packed'] }, courier: null, 'orderItems.serviceType': 'Food' }),
    Booking.countDocuments({ bookingType: 'Ride', status: 'Pending', later: false, createdAt: { $gt: new Date(Date.now() - 30 * 60_000) } }),
    Captain.countDocuments({ onDuty: true, skills: 'Food delivery' }),
    Captain.countDocuments({ onDuty: true, skills: 'Ride' }),
    Order.aggregate([
      { $match: { createdAt: { $gt: since }, status: { $nin: ['Cancelled', 'Returned'] } } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.serviceType': { $in: Object.keys(POPULAR) }, 'orderItems.gone': null } },
      { $group: { _id: '$orderItems.product', sold: { $sum: '$orderItems.qty' } } },
      { $match: { sold: { $gte: SELLS_WELL } } },
      { $sort: { sold: -1 } },
      { $limit: 20 },
    ]),
  ]);
  const level = (waiting, working) => (waiting < 3 ? 0 : waiting >= working * 3 ? 0.15 : waiting > working ? 0.08 : 0);
  return { busy: { Food: level(meals, riders), Ride: level(rides, drivers) }, popular: top.map((row) => String(row._id)) };
}

/** Every copy of the server uses the same count for the same ten minutes, so a price does not jump between two clicks. */
async function refresh() {
  const window = Math.floor(Date.now() / WINDOW);
  if (!state.on || state.window === window) return;
  const _id = 'demand';
  let kept = JSON.parse((await Setting.findById(_id).lean())?.value || '{}');
  if (kept.window !== window) {
    const fresh = { window, ...(await count()) };
    // Only the first server to finish writes. The others read what it wrote.
    await Setting.updateOne({ _id, value: { $not: new RegExp(`^{"window":${window},`) } }, { $set: { value: JSON.stringify(fresh) } }, { upsert: true }).catch((error) => { if (error.code !== 11000) throw error; });
    kept = JSON.parse((await Setting.findById(_id).lean()).value);
  }
  Object.assign(state, { window, busy: kept.busy, popular: new Set(kept.popular) });
}

/** How much more (or less) something costs right now, and why. Nothing for prices that stand still. */
function rush({ _id, serviceType }, now = Date.now()) {
  const hours = HOURS[serviceType];
  if (!state.on || !hours) return null;
  const local = new Date(now + 5.5 * 3_600_000);
  const hour = local.getUTCHours();
  const weekend = [0, 6].includes(local.getUTCDay());
  const why = [];
  let add = 0;
  const also = (amount, reason) => { if (amount) { add += amount; why.push(reason); } };
  hours.filter(([from, to]) => hour >= from && hour < to).forEach(([, , amount, reason]) => {
    // Offices are closed at the weekend, so the roads are emptier.
    also(weekend && reason.endsWith('traffic') ? amount / 2 : amount, reason);
  });
  also(state.busy[serviceType], serviceType === 'Ride' ? 'Many people want a ride' : 'Many orders right now');
  also(state.popular.has(String(_id)) && POPULAR[serviceType], 'Ordered often');
  add = Math.min(add, MOST[serviceType]);
  return add ? { percent: Math.round(add * 100), why: why.join(', ') } : null;
}

module.exports = { state, refresh, rush };
