const express = require('express');
const Business = require('../models/Business');
const Table = require('../models/Table');
const TableHour = require('../models/TableHour');
const AppError = require('../utils/AppError');
const atomically = require('../utils/atomically');
const inTurn = require('../utils/inTurn');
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
  const kitchen = await Business.findOne({ _id: id, businessType: 'Restaurant', seats: { $gt: 0 }, review: null, paused: { $ne: true }, closed: { $ne: true } }).lean();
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

const giveBack = ({ kitchen, at, guests }, session) => TableHour.updateOne({ _id: idOf(kitchen, at) }, { $inc: { taken: -guests } }, { session });

/** Run it in the turn of this kitchen and time, so nobody else is counting the same seats. */
const takeSeats = async (kitchen, at, guests, session) => {
  const _id = idOf(kitchen._id, at);
  const taken = (await TableHour.findById(_id).session(session).lean())?.taken || 0;
  if (taken + guests > kitchen.seats) throw new AppError(409, 'Not enough seats are left at that time. Try another one.');
  await TableHour.updateOne({ _id }, { $inc: { taken: guests }, $setOnInsert: { endsAt: new Date(+at + DAY) } }, { upsert: true, session });
};

router.post('/', writeLimiter, validate({ body: z.object({ kitchen: objectId, at: z.iso.datetime({ error: 'Choose a time.' }), guests: z.number().int().min(1).max(10, 'For more than 10 people, write to the help desk.'), phone, requestKey: z.uuid().optional() }) }), async (req, res) => {
  const { guests } = req.valid.body;
  const kitchen = await findKitchen(req.valid.body.kitchen);
  const at = new Date(req.valid.body.at);
  if (isoDay(+at) > isoDay(Date.now() + (DAYS - 1) * DAY) || !timesOn(kitchen, isoDay(+at)).some((time) => +time === +at)) throw new AppError(400, 'Choose one of the times shown.');
  const { requestKey } = req.valid.body;
  const user = req.user._id;
  let table;
  await inTurn([`user:${user}`, `table:${idOf(kitchen._id, at)}`], async (session) => {
    table = requestKey && (await Table.findOne({ user, requestKey, status: 'Booked' }).session(session)); // The same request, sent again.
    if (table) return;
    if ((await Table.countDocuments({ user, status: 'Booked', at: { $gt: new Date() } }).session(session)) >= MAX_HELD) throw new AppError(409, `You already have ${MAX_HELD} tables. Cancel one first.`);
    await takeSeats(kitchen, at, guests, session);
    [table] = await Table.create([{ user, kitchen: kitchen._id, at, guests, phone: req.valid.body.phone, requestKey }], { session });
  });
  res.status(201).json(table);
});

/** The table and its seats go together. */
const cancel = async (which) => {
  let table;
  await atomically(async (session) => {
    table = await Table.findOneAndUpdate({ ...which, status: 'Booked', at: { $gt: new Date() } }, { $set: { status: 'Cancelled' } }, { session });
    if (table) await giveBack(table, session);
  });
  return Boolean(table);
};

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  if (!(await cancel({ _id: req.valid.params.id, user: req.user._id }))) throw new AppError(409, 'This table can no longer be cancelled.');
  res.status(204).end();
});

module.exports = router;
/** Before an account goes, its seats are free again. */
module.exports.leaveTables = async (user) => {
  while (await cancel({ user }));
};
