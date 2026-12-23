const express = require('express');
const User = require('../models/User');
const Captain = require('../models/Captain');
const Order = require('../models/Order');
const Booking = require('../models/Booking');
const Product = require('../models/Product');
const RoleApplication = require('../models/RoleApplication');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const Offer = require('../models/Offer');
const { endAllSessions } = require('../utils/tokens');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { notify, tellWaiting } = require('../services/notices');
const { validate, z, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect, admin);

const audit = (req, action, target, detail) => AuditLog.create({ actor: req.user._id, actorName: req.user.name, action, target: String(target), detail });

/** A captain who loses access cannot finish their jobs: unstarted ones are offered again, started ones end without charge. */
const releaseJobs = async (captain) => {
  await Booking.updateMany({ captain, status: { $in: ['Confirmed', 'Arriving'] } }, { $set: { status: 'Pending' }, $unset: { captain: 1 }, $push: { statusHistory: { status: 'Pending' } } });
  await Booking.updateMany({ captain, status: 'In-Progress' }, { $set: { status: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled' } } });
};

router.get('/stats', async (req, res) => {
  const since = weekAgo();
  const live = { status: { $nin: ['Cancelled', 'Returned'] } };
  const taken = { status: { $nin: ['Pending', 'Cancelled'] } }; // A job counts once someone has agreed to do it.
  const [orders, bookings, users, pendingApplications, pendingListings, lowStock, dailyOrders, dailyBookings, byService] = await Promise.all([
    Order.aggregate([{ $match: live }, { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$totalPrice' } } }]),
    Booking.aggregate([{ $match: taken }, { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$totalPrice' } } }]),
    User.countDocuments({ status: 'active' }),
    RoleApplication.countDocuments({ status: 'pending' }),
    Product.countDocuments({ review: 'waiting' }),
    Product.find({ isActive: true, serviceType: { $in: ['Shopping', 'Food', 'Grocery', 'Pharmacy'] }, stock: { $lt: 10 } }).sort({ stock: 1 }).limit(6).select('name stock serviceType').lean(),
    Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $group: { _id: byDay('$createdAt'), revenue: { $sum: '$totalPrice' } } }]),
    Booking.aggregate([{ $match: { ...taken, createdAt: { $gte: since } } }, { $group: { _id: byDay('$createdAt'), revenue: { $sum: '$totalPrice' } } }]),
    Order.aggregate([
      { $match: live },
      { $unwind: '$orderItems' },
      { $group: { _id: '$orderItems.serviceType', revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } } } },
      { $sort: { revenue: -1 } },
    ]),
  ]);

  res.json({
    revenue: (orders[0]?.revenue || 0) + (bookings[0]?.revenue || 0),
    orders: orders[0]?.count || 0,
    bookings: bookings[0]?.count || 0,
    users,
    pendingApplications,
    pendingListings,
    lowStock,
    daily: lastDays({ orders: dailyOrders, bookings: dailyBookings }),
    byService: byService.map((row) => ({ name: row._id, revenue: row.revenue })),
  });
});

router.get('/users', validate({ query: z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).default(1) }) }), async (req, res) => {
  const { q, page } = req.valid.query;
  const match = q && { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const filter = match ? { $or: [{ name: match }, { email: match }] } : {};
  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).select('name email role status createdAt').lean(),
  ]);
  res.json({ users, page, pages: Math.max(1, Math.ceil(total / 20)), total });
});

router.patch(
  '/users/:id',
  validate({ params: idParam, body: z.object({ role: z.enum(User.ROLES).optional(), status: z.enum(['active', 'suspended']).optional() }).refine((v) => v.role || v.status, 'Choose what to change.') }),
  async (req, res) => {
    const { id } = req.valid.params;
    // Also guarantees that at least one admin always remains.
    if (id === String(req.user._id)) throw new AppError(400, 'You cannot change your own role or suspend yourself.');
    const user = await User.findById(id);
    if (!user) throw new AppError(404, 'We could not find that person.');
    const before = `${user.role}, ${user.status}`;
    const wasCaptain = user.role === 'captain';
    Object.assign(user, req.valid.body);
    user.tokenVersion += 1; // The change applies at once, on every device.
    await user.save();
    if (user.role !== 'captain') await Captain.updateOne({ user: user._id }, { $set: { onDuty: false } });
    if (user.status === 'suspended') await endAllSessions(user._id);
    if (wasCaptain && (user.role !== 'captain' || user.status !== 'active')) await releaseJobs(user._id);
    await audit(req, 'user.update', user.email, `${before} to ${user.role}, ${user.status}`);
    res.json({ _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, createdAt: user.createdAt });
  },
);

router.get('/applications', async (req, res) => {
  res.json(await RoleApplication.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(50).populate('user', 'name email').lean());
});

router.post('/applications/:id/decision', validate({ params: idParam, body: z.object({ approve: z.boolean() }) }), async (req, res) => {
  const { approve } = req.valid.body;
  const application = await RoleApplication.findOneAndUpdate(
    { _id: req.valid.params.id, status: 'pending' },
    { $set: { status: approve ? 'approved' : 'rejected', decidedBy: req.user._id, decidedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!application) throw new AppError(409, 'This application has already been decided.');
  // Only an ordinary account is promoted, so an approval can never lower an admin's access.
  if (approve) await User.updateOne({ _id: application.user, role: 'user' }, { $set: { role: application.role } });
  await audit(req, `application.${application.status}`, application.user, `${application.role}: ${application.businessName}`);
  await notify(application.user, approve ? `You are approved as a ${application.role}. Sign out and in again to open your desk.` : 'Your application was not accepted this time.', '/partner');
  res.json(application);
});

router.get('/listings', async (req, res) => res.json(await Product.find({ review: 'waiting' }).sort({ updatedAt: 1 }).limit(50).populate('seller', 'name email').lean()));

router.patch('/listings/:id', validate({ params: idParam, body: z.object({ approve: z.boolean(), note: z.string().trim().max(200).optional() }) }), async (req, res) => {
  const { approve, note } = req.valid.body;
  const listing = await Product.findOneAndUpdate({ _id: req.valid.params.id, review: 'waiting' }, approve ? { $set: { isActive: true }, $unset: { review: 1, reviewNote: 1 } } : { $set: { review: 'declined', reviewNote: note || '' } }, { returnDocument: 'after' });
  if (!listing) throw new AppError(409, 'This listing was changed or already decided. Refresh and look again.');
  await audit(req, approve ? 'listing.approve' : 'listing.decline', listing._id, listing.name);
  await notify(listing.seller, approve ? `${listing.name} is approved and on sale.` : `${listing.name} was not approved.${note ? ` ${note}` : ''}`, '/seller');
  if (approve) await tellWaiting(listing._id);
  res.json(listing);
});

const offerBody = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,20}$/, 'Use 4 to 20 letters and digits for the code.'),
  text: text(5, 120, 'The description'),
  percent: z.coerce.number().int().min(1).max(80, 'An offer can take off up to 80%.'),
  maxOff: z.coerce.number().int().min(1).max(100_000),
  minSpend: z.coerce.number().int().min(0).max(1_000_000).default(0),
  serviceType: z.enum(['Shopping', 'Food', 'Grocery', 'Pharmacy']).optional(),
});

router.get('/offers', async (req, res) => res.json(await Offer.find().sort({ createdAt: -1 }).limit(50).lean()));

router.post('/offers', validate({ body: offerBody }), async (req, res) => {
  const offer = await Offer.create(req.valid.body);
  await audit(req, 'offer.create', offer.code, offer.text);
  res.status(201).json(offer);
});

router.patch('/offers/:id', validate({ params: idParam, body: z.object({ active: z.boolean() }) }), async (req, res) => {
  const offer = await Offer.findByIdAndUpdate(req.valid.params.id, { $set: req.valid.body }, { returnDocument: 'after' });
  if (!offer) throw new AppError(404, 'We could not find that offer.');
  await audit(req, offer.active ? 'offer.start' : 'offer.stop', offer.code, offer.text);
  res.json(offer);
});

router.get('/audit', async (req, res) => res.json(await AuditLog.find().sort({ createdAt: -1 }).limit(30).select('-actor').lean()));

module.exports = router;
