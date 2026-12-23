const express = require('express');
const Booking = require('../models/Booking');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { validate, z, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { notify } = require('../services/notices');

const router = express.Router();
router.use(protect, requireRole('captain'));

const CAPTAIN_SHARE = 0.8;
const ACTIVE = ['Confirmed', 'Arriving', 'In-Progress'];
const STARTED = ['Arriving', 'In-Progress'];
const payout = (total) => Math.round(total * CAPTAIN_SHARE);

/** Jobs nobody has taken yet. A visit or ride whose hour has passed is no longer offered. */
const openJobs = (req) => ({
  status: 'Pending',
  captain: null,
  user: { $ne: req.user._id },
  $or: [{ bookingType: 'Ride', later: false }, { scheduledFor: { $gt: new Date() } }],
});

/** Before accepting, a captain sees the area and the pay, but not who booked or their full address. */
const preview = (b) => ({
  _id: b._id,
  bookingType: b.bookingType,
  serviceName: b.serviceName,
  status: b.status,
  payout: payout(b.totalPrice),
  distanceKm: b.distanceKm,
  scheduledFor: b.scheduledFor,
  from: b.pickupLocation?.address,
  to: b.dropLocation?.address,
  area: b.bookingType === 'HomeService' ? b.address?.split(',').slice(-1)[0].trim() : undefined,
  createdAt: b.createdAt,
});

const accepted = (b) => ({ ...preview(b), customer: b.user?.name?.split(' ')[0], phone: b.user?.phone || '', address: b.address, problem: b.problem, pickupLocation: b.pickupLocation, dropLocation: b.dropLocation });

router.get('/summary', async (req, res) => {
  // Midnight in India, wherever the server runs.
  const startOfDay = new Date(`${new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+05:30`);
  const mine = { captain: req.user._id, status: 'Completed' };
  const week = await Booking.aggregate([{ $match: { ...mine, completedAt: { $gte: weekAgo() } } }, { $group: { _id: byDay('$completedAt'), revenue: { $sum: { $multiply: ['$totalPrice', CAPTAIN_SHARE] } } } }]);
  const [totals] = await Booking.aggregate([
    { $match: mine },
    {
      $group: {
        _id: null,
        jobs: { $sum: 1 },
        gross: { $sum: '$totalPrice' },
        today: { $sum: { $cond: [{ $gte: ['$completedAt', startOfDay] }, '$totalPrice', 0] } },
      },
    },
  ]);
  res.json({ onDuty: req.user.onDuty, rating: req.user.rating, numRatings: req.user.numRatings, daily: lastDays({ earned: week }), completedJobs: totals?.jobs || 0, earnings: payout(totals?.gross || 0), earningsToday: payout(totals?.today || 0) });
});

router.put('/duty', validate({ body: z.object({ onDuty: z.boolean() }) }), async (req, res) => {
  const { onDuty } = req.valid.body;
  // Something accepted for a later day does not keep anyone on duty until then.
  const busy = { captain: req.user._id, $or: [{ bookingType: 'Ride', later: false, status: { $in: ACTIVE } }, { status: { $in: STARTED } }] };
  if (!onDuty && (await Booking.exists(busy))) throw new AppError(409, 'Finish your current job before going off duty.');
  await User.updateOne({ _id: req.user._id }, { $set: { onDuty } });
  res.json({ onDuty });
});

router.get('/jobs', async (req, res) => {
  const [mine, open] = await Promise.all([
    Booking.find({ captain: req.user._id, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).populate('user', 'name phone').lean(),
    req.user.onDuty
      ? Booking.find(openJobs(req)).sort({ createdAt: 1 }).limit(20).lean()
      : [],
  ]);
  res.json({ mine: mine.map(accepted), open: open.map(preview) });
});

router.post('/jobs/:id/accept', validate({ params: idParam }), async (req, res) => {
  if (!req.user.onDuty) throw new AppError(409, 'Go on duty to accept jobs.');
  if (await Booking.exists({ captain: req.user._id, bookingType: 'Ride', $or: [{ later: false, status: { $in: ACTIVE } }, { status: { $in: STARTED } }] })) throw new AppError(409, 'Finish your current ride before taking another job.');
  // Whoever's update matches first gets the job. For everyone else the filter no longer matches.
  const booking = await Booking.findOneAndUpdate(
    { _id: req.valid.params.id, ...openJobs(req) },
    { $set: { captain: req.user._id, status: 'Confirmed' }, $push: { statusHistory: { status: 'Confirmed' } } },
    { returnDocument: 'after' },
  ).populate('user', 'name phone').catch((error) => {
    throw error.code === 11000 ? new AppError(409, 'Finish your current ride before taking another job.') : error;
  });
  if (!booking) throw new AppError(409, 'Another captain took this job, or it was cancelled.');
  await notify(booking.user._id, `${req.user.name} has taken your ${booking.serviceName} booking.`, '/orders?tab=bookings');
  res.json(accepted(booking));
});

router.post('/jobs/:id/advance', validate({ params: idParam }), async (req, res) => {
  const job = await Booking.findOne({ _id: req.valid.params.id, captain: req.user._id }).lean();
  if (!job) throw new AppError(404, 'We could not find that job.');
  const status = Booking.CAPTAIN_FLOW[job.status];
  if (!status) throw new AppError(409, `This job is ${job.status.toLowerCase()}.`);
  const changes = { status };
  if (status === 'Completed') Object.assign(changes, { completedAt: new Date(), paymentStatus: 'Paid' });
  const updated = await Booking.findOneAndUpdate({ _id: job._id, captain: req.user._id, status: job.status }, { $set: changes, $push: { statusHistory: { status } } }, { returnDocument: 'after' }).populate('user', 'name phone');
  if (!updated) throw new AppError(409, 'This job just changed. Refresh and try again.');
  const NEWS = { Arriving: 'is on the way', 'In-Progress': 'has started', Completed: 'is finished. How was it?' };
  await notify(updated.user._id, `${updated.serviceName} ${NEWS[status]}${status === 'Completed' ? '' : '.'}`, '/orders?tab=bookings');
  res.json(accepted(updated));
});

module.exports = router;
