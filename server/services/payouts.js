const Booking = require('../models/Booking');
const Order = require('../models/Order');
const Payout = require('../models/Payout');
const { CAPTAIN_SHARE, TAX_RATE } = require('./pricing');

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

/** What each person's week comes to. Sellers are owed their sales. Captains keep the cash they collect and owe the town its share of it. */
async function weekOf(kind, week, person) {
  const at = range(week);
  if (kind === 'captain') {
    const rows = await Booking.aggregate([
      { $match: { status: 'Completed', completedAt: at, captain: person || { $ne: null } } },
      { $group: { _id: '$captain', jobs: { $sum: 1 }, collected: { $sum: '$totalPrice' }, kept: { $sum: { $round: [{ $multiply: ['$totalPrice', CAPTAIN_SHARE] }, 0] } } } },
    ]);
    return rows.map(({ _id, jobs, collected, kept }) => ({ person: _id, jobs, collected, amount: kept - collected }));
  }
  const [goods, stays] = await Promise.all([
    Order.aggregate([
      { $match: { status: 'Delivered', deliveredAt: at, 'orderItems.seller': person || { $ne: null } } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': person || { $ne: null } } },
      { $group: { _id: '$orderItems.seller', jobs: { $sum: '$orderItems.qty' }, amount: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } } } },
    ]),
    Booking.aggregate([
      { $match: { bookingType: 'Stay', status: 'Confirmed', 'dates.checkOut': at } },
      { $lookup: { from: 'products', localField: 'service', foreignField: '_id', as: 'place' } },
      { $unwind: '$place' },
      { $match: { 'place.seller': person || { $ne: null } } },
      { $group: { _id: '$place.seller', jobs: { $sum: 1 }, amount: { $sum: { $round: [{ $divide: ['$totalPrice', 1 + TAX_RATE] }, 0] } } } },
    ]),
  ]);
  const sums = new Map();
  [...goods, ...stays].forEach(({ _id, jobs, amount }) => {
    const row = sums.get(String(_id)) || { person: _id, jobs: 0, amount: 0 };
    sums.set(String(_id), { ...row, jobs: row.jobs + jobs, amount: row.amount + amount });
  });
  return [...sums.values()];
}

/** The last six weeks of one person, newest first. */
async function statement(kind, person) {
  const weeks = [0, 1, 2, 3, 4, 5].map(mondayOf);
  const settled = new Map((await Payout.find({ person, kind, week: { $in: weeks } }).lean()).map((row) => [row.week, row]));
  const sums = await Promise.all(weeks.map((week) => weekOf(kind, week, person)));
  return weeks.map((week, i) => ({ week, jobs: sums[i][0]?.jobs || 0, amount: settled.get(week)?.amount ?? (sums[i][0]?.amount || 0), state: settled.has(week) ? 'settled' : isReady(week) ? 'ready' : 'counting' })).filter((row) => row.jobs || row.state === 'settled');
}

module.exports = { weekOf, statement, mondayOf, isReady };
