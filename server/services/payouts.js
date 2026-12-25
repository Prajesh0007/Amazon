const Booking = require('../models/Booking');
const Order = require('../models/Order');
const Payout = require('../models/Payout');
const { CAPTAIN_SHARE } = require('./pricing');

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The Monday of a week, counted back from this one. */
const mondayOf = (back = 0) => {
  const today = Date.parse(iso(Date.now() + IST));
  return iso(today - ((new Date(today).getUTCDay() + 6) % 7) * DAY - back * 7 * DAY);
};
const range = (week) => {
  const start = Date.parse(week) - IST;
  return { $gte: new Date(start), $lt: new Date(start + 7 * DAY) };
};
/** Shopping can come back for 7 days, so a week is settled once the week after it is over. */
const isReady = (week) => week <= mondayOf(2);

/**
 * What the town and each person owe each other for a time. Whoever hands something over has the cash for it: captains and
 * hosts always, sellers when they deliver themselves. They keep their part and hand over the rest: a fifth of a job, or
 * the tax. Offers and points were the town's gift, so it makes them up. Below zero means they owe the town.
 */
async function sumsFor(kind, at, person) {
  if (kind === 'captain') {
    const rows = await Booking.aggregate([
      { $match: { status: 'Completed', completedAt: at, captain: person || { $ne: null } } },
      { $group: { _id: '$captain', jobs: { $sum: 1 }, collected: { $sum: '$totalPrice' }, kept: { $sum: { $add: [{ $ifNull: ['$extrasPrice', 0] }, { $round: [{ $multiply: [{ $subtract: [{ $add: ['$totalPrice', { $ifNull: ['$discount', 0] }] }, { $ifNull: ['$extrasPrice', 0] }] }, CAPTAIN_SHARE] }, 0] }] } } } },
    ]);
    // Deliveries: they hold the customer's cash and keep their pay out of it. A later return is between the shop and the customer.
    const [drops, welcomes] = await Promise.all([
      Order.aggregate([{ $match: { courierPay: { $exists: true }, deliveredAt: at, courier: person || { $ne: null } } }, { $group: { _id: '$courier', jobs: { $sum: 1 }, collected: { $sum: '$courierCash' }, kept: { $sum: '$courierPay' } } }]),
      Booking.aggregate([{ $match: { helperDone: at, helper: person || { $ne: null } } }, { $group: { _id: '$helper', jobs: { $sum: 1 }, collected: { $sum: 0 }, kept: { $sum: '$helperPay' } } }]),
    ]);
    const all = new Map();
    [...rows, ...drops, ...welcomes].forEach(({ _id, jobs, collected, kept }) => {
      const row = all.get(String(_id)) || { person: _id, jobs: 0, collected: 0, amount: 0 };
      all.set(String(_id), { ...row, jobs: row.jobs + jobs, collected: row.collected + collected, amount: row.amount + kept - collected });
    });
    return [...all.values()];
  }
  const [goods, stays] = await Promise.all([
    Order.aggregate([
      { $match: { status: 'Delivered', deliveredAt: at, 'orderItems.seller': person || { $ne: null } } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': person || { $ne: null }, 'orderItems.gone': null } },
      { $group: { _id: { order: '$_id', seller: '$orderItems.seller' }, jobs: { $sum: '$orderItems.qty' }, sold: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } }, cashWith: { $first: '$cashWith' }, cash: { $first: { $cond: [{ $eq: ['$paymentMethod', 'Online'] }, 0, '$totalPrice'] } }, theirs: { $first: { $add: ['$shippingPrice', '$tipPrice', '$giftPrice'] } } } },
      { $group: { _id: '$_id.seller', jobs: { $sum: '$jobs' }, amount: { $sum: { $cond: [{ $eq: ['$cashWith', '$_id.seller'] }, { $subtract: [{ $add: ['$sold', '$theirs'] }, '$cash'] }, '$sold'] } } } },
    ]),
    Booking.aggregate([
      { $match: { bookingType: 'Stay', status: 'Confirmed', 'dates.checkOut': at } },
      { $lookup: { from: 'products', localField: 'service', foreignField: '_id', as: 'place' } },
      { $unwind: '$place' },
      { $match: { 'place.seller': person || { $ne: null } } },
      { $group: { _id: '$place.seller', jobs: { $sum: 1 }, amount: { $sum: { $subtract: [{ $ifNull: ['$discount', 0] }, '$taxPrice'] } } } },
    ]),
  ]);
  const sums = new Map();
  [...goods, ...stays].forEach(({ _id, jobs, amount }) => {
    const row = sums.get(String(_id)) || { person: _id, jobs: 0, amount: 0 };
    sums.set(String(_id), { ...row, jobs: row.jobs + jobs, amount: row.amount + amount });
  });
  return [...sums.values()];
}

const weekOf = (kind, week, person) => sumsFor(kind, range(week), person);

/** Everything not settled yet, whatever the week. */
async function balance(kind, person) {
  const [[all], [paid]] = await Promise.all([
    sumsFor(kind, { $lte: new Date() }, person),
    Payout.aggregate([{ $match: { person, kind } }, { $group: { _id: null, amount: { $sum: '$amount' } } }]),
  ]);
  return (all?.amount || 0) - (paid?.amount || 0);
}

/** The last six weeks of one person, newest first. */
async function statement(kind, person) {
  const weeks = [0, 1, 2, 3, 4, 5].map(mondayOf);
  const settled = new Map((await Payout.find({ person, kind, week: { $in: weeks } }).lean()).map((row) => [row.week, row]));
  const sums = await Promise.all(weeks.map((week) => weekOf(kind, week, person)));
  return weeks.map((week, i) => ({ week, jobs: sums[i][0]?.jobs || 0, amount: settled.get(week)?.amount ?? (sums[i][0]?.amount || 0), state: settled.has(week) ? 'settled' : isReady(week) ? 'ready' : 'counting' })).filter((row) => row.jobs || row.state === 'settled');
}

module.exports = { balance, weekOf, statement, mondayOf, isReady };
