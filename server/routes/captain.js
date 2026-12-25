const express = require('express');
const Booking = require('../models/Booking');
const Captain = require('../models/Captain');
const AppError = require('../utils/AppError');
const atomically = require('../utils/atomically');
const checkPin = require('../utils/checkPin');
const { validate, z, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { changePoints } = require('../services/points');
const { notify } = require('../services/notices');
const { pointsEarned, roadDistanceKm, CAPTAIN_SHARE } = require('../services/pricing');
const { statement } = require('../services/payouts');
const { writeLimiter } = require('../middleware/security');

const PARTS = require('../data/parts');
const { assignVisit, assignWaiting, cellOf, edgeOf, hasReached, nearby } = require('../services/dispatch');

const reaches = (req) => (b) => b.bookingType !== 'Ride' || b.later || hasReached(b, req.captain.place);

const router = express.Router();
router.use(protect, requireRole('captain'), async (req, res, next) => {
  req.captain = (await Captain.findOne({ user: req.user._id }).lean()) || { onDuty: false, rating: 0, numRatings: 0, skills: ['Ride'] };
  next();
});

const ACTIVE = ['Confirmed', 'Arriving', 'In-Progress'];
const STARTED = ['Arriving', 'In-Progress'];
/** The price before an offer, which the town pays for. */
const FULL = { $add: ['$totalPrice', { $ifNull: ['$discount', 0] }] };
/** Four fifths of the job, and all of any parts the customer agreed to. */
const payout = (total, extras = 0) => Math.round((total - extras) * CAPTAIN_SHARE) + extras;

/** Jobs nobody has taken yet. A visit or ride whose hour has passed is no longer offered. */
const openJobs = (req) => ({
  status: 'Pending',
  captain: null,
  user: { $ne: req.user._id },
  passedBy: { $ne: req.user._id },
  $and: [
    { $or: [...(req.captain.skills.includes('Ride') ? [{ bookingType: 'Ride' }] : []), { bookingType: 'HomeService', skill: { $in: req.captain.skills } }] },
    { $or: [{ bookingType: 'HomeService' }, { later: true }, nearby(req.captain.place)] },
    { $or: [{ bookingType: 'Ride', later: false }, { scheduledFor: { $gt: new Date() } }] },
    // Someone who was asked for by name has two hours before everyone else sees it.
    // A free visit under the guarantee stays with whoever did the job.
    { $or: [{ prefer: null }, { prefer: req.user._id }, { redoOf: null, createdAt: { $lt: new Date(Date.now() - 2 * 3_600_000) } }] },
  ],
});

/** Before accepting, a captain sees the area and the pay, but not who booked or their full address. */
const preview = (b) => ({
  _id: b._id,
  bookingType: b.bookingType,
  serviceName: b.serviceName,
  status: b.status,
  payout: payout(b.totalPrice + (b.discount || 0), b.extrasPrice),
  distanceKm: b.distanceKm,
  stops: b.stops?.map((stop) => stop.address),
  rentHours: b.rentHours,
  skill: b.skill,
  isRedo: Boolean(b.redoOf),
  scheduledFor: b.scheduledFor,
  from: b.pickupLocation?.address,
  to: b.dropLocation?.address,
  area: b.bookingType === 'HomeService' ? b.address?.split(',').slice(-1)[0].trim() : undefined,
  askedForYou: Boolean(b.prefer),
  createdAt: b.createdAt,
});

const accepted = (b) => ({ ...preview(b), customer: b.user?.name?.split(' ')[0], phone: b.user?.phone || '', address: b.address, at: b.at, problem: b.problem, photos: b.photos, extras: b.extras, collect: b.totalPrice, needsPin: Boolean(b.pin), pickupLocation: b.pickupLocation, dropLocation: b.dropLocation });

router.get('/summary', async (req, res) => {
  // Midnight in India, wherever the server runs.
  const startOfDay = new Date(`${new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+05:30`);
  const mine = { captain: req.user._id, status: 'Completed' };
  const week = await Booking.aggregate([{ $match: { ...mine, completedAt: { $gte: weekAgo() } } }, { $group: { _id: byDay('$completedAt'), revenue: { $sum: { $add: [{ $ifNull: ['$extrasPrice', 0] }, { $multiply: [{ $subtract: [FULL, { $ifNull: ['$extrasPrice', 0] }] }, CAPTAIN_SHARE] }] } } } }]);
  const [totals] = await Booking.aggregate([
    { $match: mine },
    {
      $group: {
        _id: null,
        jobs: { $sum: 1 },
        gross: { $sum: FULL },
        extras: { $sum: '$extrasPrice' },
        extrasToday: { $sum: { $cond: [{ $gte: ['$completedAt', startOfDay] }, '$extrasPrice', 0] } },
        today: { $sum: { $cond: [{ $gte: ['$completedAt', startOfDay] }, FULL, 0] } },
      },
    },
  ]);
  res.json({ onDuty: req.captain.onDuty, rating: req.captain.rating, numRatings: req.captain.numRatings, daily: lastDays({ earned: week }), completedJobs: totals?.jobs || 0, earnings: payout(totals?.gross || 0, totals?.extras), earningsToday: payout(totals?.today || 0, totals?.extrasToday) });
});

router.put('/duty', validate({ body: z.object({ onDuty: z.boolean() }) }), async (req, res) => {
  const { onDuty } = req.valid.body;
  // Something accepted for a later day does not keep anyone on duty until then.
  const busy = { captain: req.user._id, $or: [{ bookingType: 'Ride', later: false, status: { $in: ACTIVE } }, { status: { $in: STARTED } }] };
  if (!onDuty && (await Booking.exists(busy))) throw new AppError(409, 'Finish your current job before going off duty.');
  await Captain.updateOne({ user: req.user._id }, { $set: { onDuty }, ...(!onDuty && { $unset: { place: 1, cell: 1 } }) }, { upsert: true });
  if (onDuty) await assignWaiting(req.captain.skills);
  res.json({ onDuty });
});

const spot = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
/** Where they wait. Sending nothing forgets it. */
router.put('/place', validate({ body: z.object({ place: spot.nullable() }) }), async (req, res) => {
  const { place } = req.valid.body;
  await Captain.updateOne({ user: req.user._id }, place ? { $set: { place: { ...place, at: new Date() }, cell: cellOf(place) } } : { $unset: { place: 1, cell: 1 } }, { upsert: true });
  res.status(204).end();
});

router.get('/payouts', async (req, res) => res.json(await statement('captain', req.user._id)));

router.get('/jobs', async (req, res) => {
  const [mine, open] = await Promise.all([
    Booking.find({ captain: req.user._id, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).populate('user', 'name phone').lean(),
    req.captain.onDuty
      ? Booking.find(openJobs(req)).sort({ createdAt: 1 }).limit(100).lean()
      : [],
  ]);
  const { place } = req.captain;
  const away = (b) => (place?.at && b.bookingType === 'Ride' && !b.later ? roadDistanceKm(place, b.pickupLocation) : undefined);
  const offers = open.filter(reaches(req)).map((b) => ({ ...preview(b), awayKm: away(b), ...(b.bookingType === 'Ride' && b.cell && { at: { lat: b.pickupLocation.lat, lng: b.pickupLocation.lng }, cell: b.cell, hex: edgeOf(b.cell) }) })).sort((a, b) => (a.awayKm ?? 1e3) - (b.awayKm ?? 1e3));
  res.json({ mine: mine.map(accepted), open: offers });
});

router.post('/jobs/:id/accept', validate({ params: idParam }), async (req, res) => {
  if (!req.captain.onDuty) throw new AppError(409, 'Go on duty to accept jobs.');
  if (await Booking.exists({ captain: req.user._id, bookingType: 'Ride', $or: [{ later: false, status: { $in: ACTIVE } }, { status: { $in: STARTED } }] })) throw new AppError(409, 'Finish your current ride before taking another job.');
  const nowRide = await Booking.findOne({ _id: req.valid.params.id, bookingType: 'Ride', later: false }).select('rentHours cell createdAt').lean();
  if (nowRide && !hasReached(nowRide, req.captain.place)) throw new AppError(409, 'This ride is offered to captains closer to it first.');
  if (nowRide && (await Booking.exists({ captain: req.user._id, status: { $in: ACTIVE }, hours: { $in: Booking.hoursOf(Date.now(), nowRide.rentHours || 1) } }))) throw new AppError(409, 'You have another job around now. Finish that one first.');
  // Whoever's update matches first gets the job. For everyone else the filter no longer matches.
  const booking = await Booking.findOneAndUpdate(
    { _id: req.valid.params.id, ...openJobs(req) },
    { $set: { captain: req.user._id, status: 'Confirmed' }, $push: { statusHistory: { status: 'Confirmed' } } },
    { returnDocument: 'after' },
  ).populate('user', 'name phone').catch((error) => {
    if (error.code === 11000 && error.message.includes('one_job_an_hour')) throw new AppError(409, 'You already have a job within two hours of that one.');
    throw error.code === 11000 ? new AppError(409, 'Finish your current ride before taking another job.') : error;
  });
  if (!booking) throw new AppError(409, 'Another captain took this job, or it was cancelled.');
  await notify(booking.user._id, `${req.user.name} has taken your ${booking.serviceName} booking.`, '/orders?tab=bookings');
  res.json(accepted(booking));
});

/** Where the captain is, for the passenger's map. Kept only while they are on the way or driving. */
router.put('/jobs/:id/location', validate({ params: idParam, body: spot }), async (req, res) => {
  const saved = await Booking.updateOne({ _id: req.valid.params.id, captain: req.user._id, status: { $in: STARTED } }, { $set: { captainAt: { ...req.valid.body, at: new Date() } } });
  if (!saved.matchedCount) throw new AppError(409, 'You can share where you are while a job is under way.');
  res.status(204).end();
});

router.post('/jobs/:id/advance', writeLimiter, validate({ params: idParam, body: z.object({ pin: z.string().trim().max(4).optional() }) }), async (req, res) => {
  const job = await Booking.findOne({ _id: req.valid.params.id, captain: req.user._id }).lean();
  if (!job) throw new AppError(404, 'We could not find that job.');
  const status = Booking.CAPTAIN_FLOW[job.status];
  if (!status) throw new AppError(409, `This job is ${job.status.toLowerCase()}.`);
  if (status === 'In-Progress') await checkPin(Booking, job, req.valid.body.pin, { wrong: 'That PIN is not right. Ask your customer for the four digits in their app.', spent: 'Too many wrong PINs. Give the job up, or ask the help desk.' });
  if (status === 'Completed' && job.extras?.some((row) => row.state === 'asked')) throw new AppError(409, 'The customer has not answered about the extra cost yet.');
  const changes = { status };
  if (status === 'Completed') Object.assign(changes, { completedAt: new Date(), paymentStatus: 'Paid' });
  let updated;
  // A finished job and its points are saved together.
  await atomically(async (session) => {
    updated = await Booking.findOneAndUpdate({ _id: job._id, captain: req.user._id, status: job.status, ...(status === 'Completed' && { 'extras.state': { $ne: 'asked' } }) }, { $set: changes, $push: { statusHistory: { status } }, ...(status === 'Completed' && { $unset: { captainAt: 1 } }) }, { returnDocument: 'after', session }).populate('user', 'name phone');
    if (!updated) throw new AppError(409, 'This job just changed. Refresh and try again.');
    if (status === 'Completed') await changePoints(updated.user._id, pointsEarned(updated.totalPrice), 'earned', { booking: updated._id }, session);
  });
  const NEWS = { Arriving: 'is on the way', 'In-Progress': 'has started', Completed: 'is finished. How was it?' };
  await notify(updated.user._id, `${updated.serviceName} ${NEWS[status]}${status === 'Completed' ? '' : '.'}`, '/orders?tab=bookings');
  res.json(accepted(updated));
});

/** Gives a job back before it starts, so nobody waits for someone who is not coming. */
router.post('/jobs/:id/release', validate({ params: idParam }), async (req, res) => {
  const job = await Booking.findOneAndUpdate(
    { _id: req.valid.params.id, captain: req.user._id, status: { $in: ['Confirmed', 'Arriving'] } },
    { $set: { status: 'Pending', pinMisses: 0 }, $unset: { captain: 1, captainAt: 1, prefer: 1 }, $addToSet: { passedBy: req.user._id }, $push: { statusHistory: { status: 'Pending' } } },
  );
  if (!job) throw new AppError(409, 'You can give a job up only before it has started.');
  await notify(job.user, `${req.user.name.split(' ')[0]} cannot come for your ${job.serviceName}. We are finding someone else.`, '/orders?tab=bookings');
  if (job.bookingType === 'HomeService') await assignVisit(job._id);
  res.status(204).end();
});

/** Parts or work nobody could know about before. Nothing is added until the customer says yes. */
router.post('/jobs/:id/extras', writeLimiter, validate({ params: idParam, body: z.object({ what: z.string().trim().min(3, 'Say what it is for.').max(80), price: z.number().int().min(1).max(20_000, 'An extra can be up to ₹20,000.') }) }), async (req, res) => {
  const { what, price } = req.valid.body;
  const { skill } = (await Booking.findOne({ _id: req.valid.params.id, captain: req.user._id }).select('skill').lean()) || {};
  const part = PARTS[skill]?.find(([name]) => name.toLowerCase() === what.toLowerCase());
  if (part && price > part[1]) throw new AppError(400, `${part[0]} costs ₹${part[1]} on the price list.`);
  const job = await Booking.findOneAndUpdate({ _id: req.valid.params.id, captain: req.user._id, $or: [{ bookingType: 'HomeService' }, { rentHours: { $gt: 0 } }], status: 'In-Progress', 'extras.4': { $exists: false } }, { $push: { extras: { what, price, listed: Boolean(part) } } }, { returnDocument: 'after' }).populate('user', 'name phone');
  if (!job) throw new AppError(409, 'You can add up to five extras while you are working.');
  await notify(job.user._id, `${job.serviceName}: may they add ₹${req.valid.body.price} for ${req.valid.body.what}?`, '/orders?tab=bookings');
  res.status(201).json(accepted(job));
});

module.exports = router;
