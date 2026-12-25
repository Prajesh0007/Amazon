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
const Question = require('../models/Question');
const Review = require('../models/Review');
const { SKILLS } = require('./applications');
const Paper = require('../models/Paper');
const { checkOneKind, shorten } = require('../services/papers');
const { profit } = require('../services/profit');
const { updateRating } = require('../services/reviews');
const Business = require('../models/Business');
const Payout = require('../models/Payout');
const { weekOf, mondayOf, isReady } = require('../services/payouts');
const { endAllSessions } = require('../utils/tokens');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { notify, tellWaiting } = require('../services/notices');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');

const inTurn = require('../utils/inTurn');

const router = express.Router();
router.use(protect, admin);

const BUSY = ['Placed', 'Packed', 'Out for delivery'];

const audit = (req, action, target, detail) => AuditLog.create({ actor: req.user._id, actorName: req.user.name, action, target: String(target), detail });

/** A captain who loses access cannot finish their jobs: unstarted ones are offered again, started ones end without charge. */
const releaseJobs = async (captain) => {
  await Booking.updateMany({ captain, status: { $in: ['Confirmed', 'Arriving'] } }, { $set: { status: 'Pending' }, $unset: { captain: 1 }, $push: { statusHistory: { status: 'Pending' } } });
  await Order.updateMany({ courier: captain, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }, { $unset: { courier: 1, driverAt: 1 } }); // The shop or the town finishes these.
  await Booking.updateMany({ helper: captain, helperDone: null }, { $unset: { helper: 1 } });
  await Booking.updateMany({ captain, status: 'In-Progress' }, { $set: { status: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled' } } });
};

router.get('/stats', async (req, res) => {
  const since = weekAgo();
  const live = { status: { $nin: ['Cancelled', 'Returned'] } };
  const taken = { status: { $nin: ['Pending', 'Cancelled'] } }; // A job counts once someone has agreed to do it.
  const today = { $gte: new Date(`${new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+05:30`) };
  const [orders, bookings, users, pendingApplications, pendingListings, lowStock, dailyOrders, dailyBookings, byService, kept, keptToday, liveOrders, liveBookings, unassigned, onDuty] = await Promise.all([
    Order.aggregate([{ $match: live }, { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$totalPrice' } } }]),
    Booking.aggregate([{ $match: taken }, { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$totalPrice' } } }]),
    User.countDocuments({ status: 'active' }),
    RoleApplication.countDocuments({ status: 'pending' }),
    Promise.all([Product, Business].map((Model) => Model.countDocuments({ review: 'waiting' }))).then(([items, places]) => items + places),
    Product.find({ isActive: true, serviceType: { $in: ['Shopping', 'Food', 'Grocery', 'Pharmacy'] }, stock: { $lt: 10 } }).sort({ stock: 1 }).limit(6).select('name stock serviceType').lean(),
    Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $group: { _id: byDay('$createdAt'), revenue: { $sum: '$totalPrice' } } }]),
    Booking.aggregate([{ $match: { ...taken, createdAt: { $gte: since } } }, { $group: { _id: byDay('$createdAt'), revenue: { $sum: '$totalPrice' } } }]),
    Order.aggregate([
      { $match: live },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.gone': null } },
      { $group: { _id: '$orderItems.serviceType', revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } } } },
      { $sort: { revenue: -1 } },
    ]),
    profit(),
    profit(today),
    Order.aggregate([{ $match: { status: { $in: BUSY } } }, { $group: { _id: { service: { $first: '$orderItems.serviceType' }, status: '$status' }, count: { $sum: 1 } } }]),
    Booking.aggregate([{ $match: { status: { $in: ['Pending', 'Confirmed', 'Arriving', 'In-Progress'] }, 'dates.checkOut': { $not: { $lt: new Date() } } } }, { $group: { _id: { service: '$bookingType', status: '$status' }, count: { $sum: 1 } } }]),
    Promise.all([Order.countDocuments({ status: { $in: ['Placed', 'Packed'] }, courier: null, 'orderItems.serviceType': { $in: ['Pharmacy', 'Shopping'] } }), Booking.countDocuments({ bookingType: 'HomeService', status: 'Pending', scheduledFor: { $gt: new Date() } })]).then(([a, b]) => a + b),
    Captain.countDocuments({ onDuty: true }),
  ]);

  res.json({
    revenue: (orders[0]?.revenue || 0) + (bookings[0]?.revenue || 0),
    orders: orders[0]?.count || 0,
    bookings: bookings[0]?.count || 0,
    profit: kept.profit,
    profitToday: keptToday.profit,
    withoutCost: kept.withoutCost,
    live: [...liveOrders, ...liveBookings].map((row) => ({ ...row._id, count: row.count })),
    unassigned,
    onDuty,
    users,
    pendingApplications,
    pendingListings,
    lowStock,
    daily: lastDays({ orders: dailyOrders, bookings: dailyBookings }),
    byService: byService.map((row) => ({ name: row._id, revenue: row.revenue })),
  });
});

/** One service on its own: what it sold, what is happening now, what it sells and who works for it. */
const WORK = { Food: ['Food delivery'], Grocery: ['Grocery delivery'], Pharmacy: ['Medicine delivery'], Shopping: ['Shopping delivery'], Stay: ['Stay welcome'], Ride: ['Ride'], HomeService: SKILLS.filter((skill) => !/Ride|delivery|Stay/.test(skill)) };
router.get('/service/:type', validate({ params: z.object({ type: z.enum(Product.SERVICE_TYPES) }) }), async (req, res) => {
  const { type } = req.valid.params;
  const booked = ['Stay', 'Ride', 'HomeService'].includes(type);
  const since = weekAgo();
  const lines = (match) => [{ $match: { 'orderItems.serviceType': type, status: { $nin: ['Cancelled', 'Returned'] }, ...match } }, { $unwind: '$orderItems' }, { $match: { 'orderItems.serviceType': type, 'orderItems.gone': null } }];
  const money = { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } };
  const jobs = { bookingType: type, status: { $nin: ['Pending', 'Cancelled'] } };
  const busy = BUSY;
  const [totals, week, live, items, partners] = await Promise.all([
    booked ? Booking.aggregate([{ $match: jobs }, { $group: { _id: null, revenue: { $sum: '$totalPrice' }, count: { $sum: 1 } } }])
      : Order.aggregate([...lines(), { $group: { _id: '$_id', revenue: money } }, { $group: { _id: null, revenue: { $sum: '$revenue' }, count: { $sum: 1 } } }]),
    booked ? Booking.aggregate([{ $match: { ...jobs, createdAt: { $gte: since } } }, { $group: { _id: byDay('$createdAt'), revenue: { $sum: '$totalPrice' } } }])
      : Order.aggregate([...lines({ createdAt: { $gte: since } }), { $group: { _id: byDay('$createdAt'), revenue: money } }]),
    booked ? Booking.find({ bookingType: type, status: { $in: ['Pending', 'Confirmed', 'Arriving', 'In-Progress'] }, 'dates.checkOut': { $not: { $lt: new Date() } } }).sort({ createdAt: -1 }).limit(30).select('skill serviceName status createdAt scheduledFor dates totalPrice pickupLocation.address dropLocation.address address user captain helper').populate('user captain helper', 'name').lean()
      : Order.countDocuments({ 'orderItems.serviceType': type, status: { $in: busy } }),
    Product.find({ serviceType: type, review: null, paused: null }).select('name price +cost stock images isActive category variants seller').sort({ isActive: -1, stock: 1, name: 1 }).limit(200).lean(),
    Captain.find({ skills: { $in: WORK[type] } }).select('user onDuty rating numRatings skills').populate('user', 'name phone status role').limit(100).lean(),
  ]);
  const hands = partners.filter((row) => row.user?.role === 'captain' && row.user.status === 'active');
  const carrying = await Order.aggregate([{ $match: { courier: { $in: hands.map((row) => row.user._id) }, status: { $in: busy } } }, { $group: { _id: '$courier', count: { $sum: 1 } } }]);
  const loads = new Map(carrying.map((row) => [String(row._id), row.count]));
  res.json({
    revenue: totals[0]?.revenue || 0,
    count: totals[0]?.count || 0,
    live: booked ? live.length : live,
    bookings: booked ? live : [],
    daily: lastDays({ sales: week }),
    items,
    partners: hands.map((row) => ({ _id: row._id, userId: row.user._id, name: row.user.name, phone: row.user.phone || '', onDuty: row.onDuty, rating: row.rating, numRatings: row.numRatings, carrying: loads.get(String(row.user._id)) || 0 })),
  });
});

/** Price, stock and whether it is on sale, without opening the whole listing. */
router.patch('/items/:id', validate({ params: idParam, body: z.object({ price: z.number().min(1).max(10_000_000).optional(), cost: z.number().min(0).max(10_000_000).optional(), stock: z.number().int().min(0).max(100_000).optional(), stockWas: z.number().int().min(0).optional(), isActive: z.boolean().optional() }).refine((v) => v.stock === undefined || v.stockWas !== undefined, 'Say how many there were.') }), async (req, res) => {
  const { price, cost, stock, stockWas, isActive } = req.valid.body;
  const old = await Product.findOne({ _id: req.valid.params.id, review: null, paused: null }).lean();
  if (!old) throw new AppError(404, 'We could not find that item.');
  if ((price !== undefined || cost !== undefined || stock !== undefined) && (old.seller || old.variants)) throw new AppError(409, 'Its seller sets the price and the stock.');
  // Someone may have bought one while the page was open, so the count has to be the one the admin saw.
  const item = await Product.findOneAndUpdate({ _id: old._id, ...(stock !== undefined && { stock: stockWas }) }, { $set: { ...(price !== undefined && { price }), ...(cost !== undefined && { cost }), ...(stock !== undefined && { stock }), ...(isActive !== undefined && { isActive }) } }, { returnDocument: 'after' }).lean();
  if (!item) throw new AppError(409, 'The stock just changed. Look at the new number and try again.');
  const before = `₹${old.price}, ${old.stock} in stock`;
  if (!old.stock && item.stock > 0 && item.isActive) await tellWaiting(item._id);
  await audit(req, 'item.update', item.name, `${before} to ₹${item.price}, ${item.stock} in stock${item.isActive ? '' : ', off sale'}`);
  res.json({ _id: item._id, price: item.price, stock: item.stock, isActive: item.isActive });
});

router.get('/users', validate({ query: z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).default(1) }) }), async (req, res) => {
  const { q, page } = req.valid.query;
  const match = q && { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const filter = match ? { $or: [{ name: match }, { email: match }] } : {};
  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).select('name email role status createdAt').lean(),
  ]);
  const desks = new Map((await Captain.find({ user: { $in: users.map((user) => user._id) } }).select('user skills').lean()).map((desk) => [String(desk.user), desk.skills]));
  res.json({ users: users.map((user) => (user.role === 'captain' ? { ...user, skills: desks.get(String(user._id)) || ['Ride'] } : user)), page, pages: Math.max(1, Math.ceil(total / 20)), total });
});

router.patch(
  '/users/:id',
  validate({ params: idParam, body: z.object({ role: z.enum(User.ROLES).optional(), status: z.enum(['active', 'suspended']).optional() }).refine((v) => v.role || v.status, 'Choose what to change.') }),
  async (req, res) => {
    const { id } = req.valid.params;
    // Also guarantees that at least one admin always remains.
    if (id === String(req.user._id)) throw new AppError(400, 'You cannot change your own role or suspend yourself.');
    let user;
    let before;
    let wasCaptain;
    let wasSelling;
    const sells = () => user.role === 'seller' && user.status === 'active';
    await inTurn(['roles'], async (session) => {
      // Two admins who remove each other take turns, and the second is no longer one.
      if (!(await User.exists({ _id: req.user._id, role: 'admin', status: 'active' }).session(session))) throw new AppError(403, 'Your account does not have access to this.');
      user = await User.findById(id).session(session);
      if (!user) throw new AppError(404, 'We could not find that person.');
      before = `${user.role}, ${user.status}`;
      wasCaptain = user.role === 'captain';
      wasSelling = sells();
      Object.assign(user, req.valid.body);
      user.tokenVersion += 1; // The change applies at once, on every device.
      await user.save({ session });
    });
    if (user.role !== 'captain') await Captain.updateOne({ user: user._id }, { $set: { onDuty: false } });
    if (user.status === 'suspended') await endAllSessions(user._id);
    if (wasCaptain && (user.role !== 'captain' || user.status !== 'active')) await releaseJobs(user._id);
    if (wasSelling !== sells()) await Business.updateOne({ owner: user._id }, sells() ? { $unset: { paused: 1 } } : { $set: { paused: true } });
    if (wasSelling && !sells()) await Product.updateMany({ seller: user._id, isActive: true }, { $set: { isActive: false, paused: true } });
    if (sells() && !wasSelling) await Product.updateMany({ seller: user._id, paused: true }, { $set: { isActive: true }, $unset: { paused: 1 } });
    await audit(req, 'user.update', user.email, `${before} to ${user.role}, ${user.status}`);
    res.json({ _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, createdAt: user.createdAt });
  },
);

router.put('/captains/:id/skills', validate({ params: idParam, body: z.object({ skills: z.array(z.enum(SKILLS)).min(1, 'Choose at least one.').max(SKILLS.length) }) }), async (req, res) => {
  const { id } = req.valid.params;
  checkOneKind(req.valid.body.skills);
  if (!(await User.exists({ _id: id, role: 'captain' }))) throw new AppError(404, 'We could not find that captain.');
  await Captain.updateOne({ user: id }, { $set: { skills: req.valid.body.skills } }, { upsert: true });
  await audit(req, 'captain.skills', id, req.valid.body.skills.join(', '));
  res.status(204).end();
});

/** Takes a review or a question off the site for good. */
router.delete('/reviews/:id', validate({ params: idParam }), async (req, res) => {
  const review = await Review.findByIdAndDelete(req.valid.params.id);
  if (!review) throw new AppError(404, 'That review is already gone.');
  await updateRating(review.product);
  await audit(req, 'review.remove', review.user, review.comment.slice(0, 120));
  res.status(204).end();
});

router.delete('/questions/:id', validate({ params: idParam }), async (req, res) => {
  const question = await Question.findByIdAndDelete(req.valid.params.id);
  if (!question) throw new AppError(404, 'That question is already gone.');
  await audit(req, 'question.remove', question.user, question.question.slice(0, 120));
  res.status(204).end();
});

const DELIVERS = { Food: 'Food delivery', Grocery: 'Grocery delivery', Pharmacy: 'Medicine delivery', Shopping: 'Shopping delivery' };
/** Someone who may do this kind of work and is not suspended. */
const workerFor = async (id, skills) => {
  const [person, desk] = await Promise.all([User.findOne({ _id: id, role: 'captain', status: 'active' }).select('name').lean(), Captain.findOne({ user: id }).select('skills').lean()]);
  if (!person || !skills.every((skill) => desk?.skills.includes(skill))) throw new AppError(409, `Choose a partner who may do this: ${skills.join(', ')}.`);
  return person;
};
const toPartner = z.object({ partner: objectId });

/** Gives an order to a partner. Until they have collected it, it can be given to someone else. */
router.post('/orders/:id/assign', validate({ params: idParam, body: toPartner }), async (req, res) => {
  const { partner } = req.valid.body;
  const before = await Order.findOne({ _id: req.valid.params.id, status: { $in: ['Placed', 'Packed'] } }).select('orderItems user courier').lean();
  if (!before) throw new AppError(409, 'This order has already left, or it was cancelled.');
  if (String(before.user) === partner) throw new AppError(409, 'They ordered this themselves.');
  const person = await workerFor(partner, [...new Set(before.orderItems.map((line) => DELIVERS[line.serviceType]))]);
  const saved = await Order.updateOne({ _id: before._id, status: { $in: ['Placed', 'Packed'] }, courier: before.courier ?? null }, { $set: { courier: partner }, $unset: { driverAt: 1 } });
  if (!saved.modifiedCount && String(before.courier) !== partner) throw new AppError(409, 'This order just changed. Look again.');
  const what = before.orderItems[0].name;
  await notify(partner, `You are asked to bring an order with ${what}.`, '/partners/desk');
  if (before.courier && String(before.courier) !== partner) await notify(before.courier, `Someone else will bring the order with ${what}.`, '/partners/desk');
  await notify(before.user, `${person.name.split(' ')[0]} will bring your order with ${what}.`, `/orders/${before._id}`);
  await audit(req, 'order.assign', before._id, person.name);
  res.status(204).end();
});

/** Gives a home visit to a worker. */
router.post('/bookings/:id/assign', validate({ params: idParam, body: toPartner }), async (req, res) => {
  const { partner } = req.valid.body;
  const open = { _id: req.valid.params.id, bookingType: 'HomeService', status: 'Pending', scheduledFor: { $gt: new Date() }, user: { $ne: partner } };
  const visit = await Booking.findOne(open).select('skill serviceName user').lean();
  if (!visit) throw new AppError(409, 'This visit is taken, cancelled or already over.');
  const person = await workerFor(partner, [visit.skill]);
  const saved = await Booking.updateOne(open, { $set: { captain: partner, status: 'Confirmed' }, $push: { statusHistory: { status: 'Confirmed' } } }).catch((error) => {
    throw error.code === 11000 ? new AppError(409, `${person.name} already has a job around that time.`) : error;
  });
  if (!saved.modifiedCount) throw new AppError(409, 'This visit was just taken. Look again.');
  await Promise.all([notify(partner, `You are asked to do ${visit.serviceName}.`, '/partners/desk'), notify(visit.user, `${person.name} will come for your ${visit.serviceName}.`, '/orders?tab=bookings')]);
  await audit(req, 'booking.assign', visit._id, person.name);
  res.status(204).end();
});

/** Gives one of the town's own restaurants to the person who runs it, so they can sign in and take its orders. */
router.put('/kitchens/:id/owner', validate({ params: idParam, body: z.object({ email: z.string().trim().toLowerCase().max(160) }) }), async (req, res) => {
  const [place, person] = await Promise.all([Business.findOne({ _id: req.valid.params.id, businessType: 'Restaurant' }), User.findOne({ email: req.valid.body.email, status: 'active' })]);
  if (!place) throw new AppError(404, 'We could not find that restaurant.');
  if (!person) throw new AppError(404, 'Nobody has signed up with that email. Ask them to create an account first.');
  if (!['user', 'seller'].includes(person.role)) throw new AppError(409, `${person.name} already has another kind of account.`);
  if (await Business.exists({ owner: person._id, _id: { $ne: place._id } })) throw new AppError(409, `${person.name} already runs another restaurant.`);
  // Someone who already runs it does not lose it by a slip of the hand.
  const given = await Business.updateOne({ _id: place._id, owner: null }, { $set: { owner: person._id } });
  if (!given.modifiedCount) throw new AppError(409, `${place.name} already has someone who runs it.`);
  await Product.updateMany({ business: place._id, serviceType: 'Food' }, { $set: { seller: person._id } });
  if (person.role === 'user') { person.role = 'seller'; person.tokenVersion += 1; await person.save(); await endAllSessions(person._id); }
  await notify(person._id, `You now run ${place.name}. Sign in on the restaurant site to take its orders.`, '/business/desk');
  await audit(req, 'kitchen.owner', place._id, `${place.name} to ${person.email}`);
  res.status(204).end();
});

/** A paper, for as long as its application is waiting. */
router.get('/papers/:id', validate({ params: idParam }), async (req, res) => {
  const paper = await Paper.findById(req.valid.params.id).select('+image');
  if (!paper) throw new AppError(404, 'That photo is gone.');
  await audit(req, 'paper.open', paper.user, paper.kind);
  res.set('Cache-Control', 'no-store').type(paper.type).send(paper.image);
});

router.get('/applications', async (req, res) => {
  const waiting = await RoleApplication.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(50).populate('user', 'name email').lean();
  const photos = await Paper.find({ user: { $in: waiting.filter((row) => row.role === 'captain').map((row) => row.user?._id) } }).select('user kind').lean();
  res.json(waiting.map((row) => ({ ...row, photos: photos.filter((photo) => String(photo.user) === String(row.user?._id)).map(({ _id, kind }) => ({ _id, kind })) })));
});

router.post('/applications/:id/decision', validate({ params: idParam, body: z.object({ approve: z.boolean(), reason: z.string().trim().max(200).optional() }) }), async (req, res) => {
  const { approve, reason } = req.valid.body;
  const application = await RoleApplication.findOneAndUpdate(
    { _id: req.valid.params.id, status: 'pending' },
    { $set: { status: approve ? 'approved' : 'rejected', ...(!approve && reason && { reason }), decidedBy: req.user._id, decidedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!application) throw new AppError(409, 'This application has already been decided.');
  // The photos have done their job. Of the numbers, the last four characters are enough from now on.
  if (application.role === 'captain') {
    await Paper.deleteMany({ user: application.user });
    if (application.papers) await RoleApplication.updateOne({ _id: application._id }, { $set: { papers: shorten(application.toObject().papers) }, ...(!approve && { $unset: { panPrint: 1 } }) });
  }
  // Only an ordinary account is promoted, so an approval can never lower an admin's access.
  if (approve) await User.updateOne({ _id: application.user, role: 'user' }, { $set: { role: application.role } });
  if (approve && application.role === 'seller') await Business.updateOne({ owner: application.user }, { $unset: { paused: 1 } });
  if (approve && application.role === 'seller') await Product.updateMany({ seller: application.user, paused: true }, { $set: { isActive: true }, $unset: { paused: 1 } });
  if (approve && application.role === 'captain') await Captain.updateOne({ user: application.user }, { $set: { skills: application.skills || ['Ride'] } }, { upsert: true });
  await audit(req, `application.${application.status}`, application.user, `${application.role}: ${application.businessName}`);
  await notify(application.user, approve ? 'You are approved. Sign out and in again to open your desk.' : `Your application was not accepted this time.${reason ? ` ${reason}` : ''}`, application.role === 'captain' ? '/partners/join' : '/business/join');
  res.json({ _id: application._id, status: application.status });
});

router.get('/listings', async (req, res) => res.json(await Product.find({ review: 'waiting' }).sort({ updatedAt: 1 }).limit(50).populate('seller', 'name email').lean()));

router.patch('/listings/:id', validate({ params: idParam, body: z.object({ approve: z.boolean(), note: z.string().trim().max(200).optional(), seen: z.iso.datetime().optional() }) }), async (req, res) => {
  const { approve, note, seen } = req.valid.body;
  const found = await Product.findById(req.valid.params.id).select('seller').lean();
  if (approve && !(await User.exists({ _id: found?.seller, role: 'seller', status: 'active' }))) throw new AppError(409, 'This seller is suspended or no longer sells here, so nothing of theirs can go on sale.');
  // Not if the seller has changed it since the admin looked.
  const listing = await Product.findOneAndUpdate({ _id: req.valid.params.id, review: 'waiting', ...(seen && { updatedAt: new Date(seen) }) }, approve ? { $set: { isActive: true }, $unset: { review: 1, reviewNote: 1 } } : { $set: { review: 'declined', reviewNote: note || '' } }, { returnDocument: 'after' });
  if (!listing) throw new AppError(409, 'This listing was changed or already decided. Refresh and look again.');
  await audit(req, approve ? 'listing.approve' : 'listing.decline', listing._id, listing.name);
  await notify(listing.seller, approve ? `${listing.name} is approved and on sale.` : `${listing.name} was not approved.${note ? ` ${note}` : ''}`, '/business/desk');
  if (approve) await tellWaiting(listing._id);
  res.json(listing);
});

router.get('/restaurants', async (req, res) => res.json(await Business.find({ review: 'waiting' }).sort({ updatedAt: 1 }).limit(50).populate('owner', 'name email').lean()));

router.patch('/restaurants/:id', validate({ params: idParam, body: z.object({ approve: z.boolean(), note: z.string().trim().max(200).optional(), seen: z.iso.datetime() }) }), async (req, res) => {
  const { approve, note, seen } = req.valid.body;
  // Not if the owner has changed it since the admin looked.
  const found = await Business.findOneAndUpdate({ _id: req.valid.params.id, review: 'waiting', updatedAt: new Date(seen) }, approve ? { $set: { isVerified: true }, $unset: { review: 1, reviewNote: 1 } } : { $set: { review: 'declined', reviewNote: note || '' } }, { returnDocument: 'after' });
  if (!found) throw new AppError(409, 'This restaurant was changed or already decided. Refresh and look again.');
  await audit(req, approve ? 'restaurant.approve' : 'restaurant.decline', found._id, found.name);
  await notify(found.owner, approve ? `${found.name} is approved and open to customers.` : `${found.name} was not approved.${note ? ` ${note}` : ''}`, '/business/desk');
  res.json(found);
});

/** When a kitchen cooks. */
router.patch('/kitchens/:id', validate({ params: idParam, body: z.object({ opens: z.number().int().min(0).max(23), closes: z.number().int().min(1).max(24) }).refine((v) => v.opens < v.closes, 'It has to close after it opens.') }), async (req, res) => {
  const kitchen = await Business.findOneAndUpdate({ _id: req.valid.params.id, businessType: 'Restaurant' }, { $set: { hours: req.valid.body } }, { returnDocument: 'after' });
  if (!kitchen) throw new AppError(404, 'We could not find that kitchen.');
  await audit(req, 'kitchen.hours', kitchen._id, `${kitchen.name}: ${kitchen.hours.opens} to ${kitchen.hours.closes}`);
  res.json(kitchen);
});

const payoutKey = z.object({ kind: z.enum(['seller', 'captain']), week: z.iso.date() });
/** Everyone with something to settle for one finished week. */
router.get('/payouts', validate({ query: z.object({ back: z.coerce.number().int().min(2).max(12).default(2) }) }), async (req, res) => {
  const week = mondayOf(req.valid.query.back);
  const settled = await Payout.find({ week }).lean();
  const rows = (await Promise.all(['seller', 'captain'].map(async (kind) => (await weekOf(kind, week)).map((row) => ({ ...row, kind }))))).flat();
  const people = new Map((await User.find({ _id: { $in: rows.map((row) => row.person) } }).select('name email').lean()).map((p) => [String(p._id), p]));
  res.json({ week, rows: rows.map((row) => {
    const done = settled.find((other) => other.kind === row.kind && String(other.person) === String(row.person));
    return { ...row, amount: done?.amount ?? row.amount, settled: Boolean(done), person: people.get(String(row.person)) };
  }) });
});

router.post('/payouts', validate({ body: payoutKey.extend({ person: objectId }) }), async (req, res) => {
  const { kind, week, person } = req.valid.body;
  if (new Date(week).getUTCDay() !== 1 || !isReady(week)) throw new AppError(400, 'That week is not finished yet, or things from it can still be returned.');
  const [row] = await weekOf(kind, week, new User.base.Types.ObjectId(person));
  if (!row) throw new AppError(404, 'There is nothing to settle for that week.');
  await Payout.create({ person, kind, week, amount: row.amount, settledBy: req.user._id }).catch((error) => { throw error.code === 11000 ? new AppError(409, 'That week is already settled.') : error; });
  await audit(req, 'payout.settle', person, `${kind}, week of ${week}: ${row.amount}`);
  await notify(person, `Your week of ${week} is settled.`, kind === 'seller' ? '/business/desk' : '/partners/desk');
  res.status(201).json({ amount: row.amount });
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
