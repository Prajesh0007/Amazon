const express = require('express');
const Business = require('../models/Business');
const Table = require('../models/Table');
const TableHour = require('../models/TableHour');
const AppError = require('../utils/AppError');
const { validate, z, objectId, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { phone } = require('./orders');

const router = express.Router();

const DAY = 86_400_000;
const DAYS = 7;
const MAX_HELD = 3;
const isoDay = (ms) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** The times a kitchen seats people on one day: every two hours, and none that starts within half an hour. */
const timesOn = ({ hours }, day) => {
  const { opens = 0, closes = 24 } = hours || {};
  return Array.from({ length: Math.floor((closes - opens) / 2) }, (_, i) => new Date(`${day}T${String(opens + i * 2).padStart(2, '0')}:00:00+05:30`)).filter((time) => time - Date.now() > 30 * 60_000);
};
const idOf = (kitchen, time) => `${kitchen}|${new Date(time).toISOString()}`;
const findKitchen = async (id) => {
  const kitchen = await Business.findOne({ _id: id, businessType: 'Restaurant', seats: { $gt: 0 } }).lean();
  if (!kitchen) throw new AppError(404, 'That kitchen has no tables.');
  return kitchen;
};

router.get('/', validate({ query: z.object({ kitchen: objectId, day: z.iso.date('Choose a day.') }) }), async (req, res) => {
  const { kitchen: id, day } = req.valid.query;
  const kitchen = await findKitchen(id);
  if (day < isoDay(Date.now()) || day > isoDay(Date.now() + (DAYS - 1) * DAY)) throw new AppError(400, 'Tables can be kept for the next 7 days.');
  const times = timesOn(kitchen, day);
  const rows = new Map((await TableHour.find({ _id: { $in: times.map((time) => idOf(id, time)) } }).lean()).map((row) => [row._id, row.taken]));
  res.json(times.map((time) => ({ at: time, left: kitchen.seats - (rows.get(idOf(id, time)) || 0) })));
});

router.use(protect);

router.get('/mine', async (req, res) => res.json(await Table.find({ user: req.user._id, status: 'Booked', at: { $gt: new Date(Date.now() - 2 * 3_600_000) } }).sort({ at: 1 }).populate('kitchen', 'name location.address').lean()));

/** For whoever runs the kitchens. */
router.get('/all', admin, async (req, res) => res.json(await Table.find({ status: 'Booked', at: { $gt: new Date(Date.now() - 2 * 3_600_000) } }).sort({ at: 1 }).limit(200).populate('kitchen', 'name').populate('user', 'name').lean()));

const giveBack = ({ kitchen, at, guests }) => TableHour.updateOne({ _id: idOf(kitchen, at) }, { $inc: { taken: -guests } });

const takeSeats = async (kitchen, at, guests) => {
  const room = { _id: idOf(kitchen._id, at), taken: { $lte: kitchen.seats - guests } };
  const take = { $inc: { taken: guests }, $setOnInsert: { endsAt: new Date(+at + DAY) } };
  try {
    // With no room the filter misses, the upsert tries to insert, and the id that is already there refuses it.
    await TableHour.updateOne(room, take, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (!(await TableHour.updateOne(room, take)).modifiedCount) throw new AppError(409, 'Not enough seats are left at that time. Try another one.');
  }
};

router.post('/', writeLimiter, validate({ body: z.object({ kitchen: objectId, at: z.iso.datetime({ error: 'Choose a time.' }), guests: z.number().int().min(1).max(10, 'For more than 10 people, write to the help desk.'), phone }) }), async (req, res) => {
  const { guests } = req.valid.body;
  const kitchen = await findKitchen(req.valid.body.kitchen);
  const at = new Date(req.valid.body.at);
  if (isoDay(+at) > isoDay(Date.now() + (DAYS - 1) * DAY) || !timesOn(kitchen, isoDay(+at)).some((time) => +time === +at)) throw new AppError(400, 'Choose one of the times shown.');
  // shortcut: counted before the table is saved, so requests sent at the same moment can go one or two over.
  if ((await Table.countDocuments({ user: req.user._id, status: 'Booked', at: { $gt: new Date() } })) >= MAX_HELD) throw new AppError(409, `You already have ${MAX_HELD} tables. Cancel one first.`);
  await takeSeats(kitchen, at, guests);
  const seats = { kitchen: kitchen._id, at, guests };
  const table = await Table.create({ user: req.user._id, ...seats, phone: req.valid.body.phone }).catch(async (error) => {
    await giveBack(seats);
    throw error;
  });
  res.status(201).json(table);
});

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  const table = await Table.findOneAndUpdate({ _id: req.valid.params.id, user: req.user._id, status: 'Booked', at: { $gt: new Date() } }, { $set: { status: 'Cancelled' } });
  if (!table) throw new AppError(409, 'This table can no longer be cancelled.');
  await giveBack(table);
  res.status(204).end();
});

module.exports = router;
/** Before an account goes, its seats are free again. */
module.exports.leaveTables = async (user) => {
  for (const table of await Table.find({ user, status: 'Booked', at: { $gt: new Date() } }).lean()) await giveBack(table);
};
