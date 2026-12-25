const express = require('express');
const Booking = require('../models/Booking');
const Captain = require('../models/Captain');
const Order = require('../models/Order');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');
const checkPin = require('../utils/checkPin');
const inTurn = require('../utils/inTurn');
const { validate, z, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { notify } = require('../services/notices');
const { roadDistanceKm, DELIVERY_PAY, WELCOME_PAY } = require('../services/pricing');
const { setStatus } = require('./orders');
const { deliveryCost, detourKm, edgeOf, hasReached, nearby } = require('../services/dispatch');

/** What someone has to be trusted with to bring each kind of thing. An admin agrees to each. */
const CARRIES = { Food: 'Food delivery', Grocery: 'Grocery delivery', Pharmacy: 'Medicine delivery', Shopping: 'Shopping delivery' };
const WELCOME = 'Stay welcome';
const AT_ONCE = 3;
const DAY = 86_400_000;

const router = express.Router();
router.use(protect, requireRole('captain'), async (req, res, next) => {
  req.captain = (await Captain.findOne({ user: req.user._id }).lean()) || { onDuty: false, skills: ['Ride'] };
  next();
});

/** Live orders nobody is bringing yet, if this person may carry everything in them. */
const openOrders = (req) => ({
  status: { $in: ['Placed', 'Packed'] },
  courier: null,
  user: { $ne: req.user._id },
  orderItems: { $not: { $elemMatch: { serviceType: { $nin: Object.keys(CARRIES).filter((type) => req.captain.skills.includes(CARRIES[type])) } } } },
  $and: [
    // An order for later shows up three hours before it is wanted.
    { $or: [{ slot: null }, { slot: { $lt: new Date(Date.now() + 3 * 3_600_000) } }] },
    nearby(req.captain.place),
  ],
});

/** Guests arriving in the next three days who have nobody to hand them the keys. */
const openWelcomes = (req) => ({ bookingType: 'Stay', status: 'Confirmed', helper: null, pin: { $exists: true }, user: { $ne: req.user._id }, 'dates.checkIn': { $gt: new Date(Date.now() - DAY), $lt: new Date(Date.now() + 3 * DAY) } });

const shopsOf = async (orders) => {
  const products = await Product.find({ _id: { $in: orders.map((order) => order.orderItems[0].product) } }).select('business').populate('business', 'name location').lean();
  return new Map(products.map((product) => [String(product._id), product.business]));
};

/** What the customer still has to pay at the door. */
const cashFor = (order) => (order.paymentMethod === 'Online' ? 0 : order.totalPrice);

/** Before accepting, a partner sees where it starts, the part of town it goes to and the pay, but not who ordered it. */
const preview = (order, shops, place) => {
  const shop = shops.get(String(order.orderItems[0].product));
  const lines = order.orderItems.filter((line) => !line.gone);
  const from = shop?.location?.coordinates;
  return {
    _id: order._id,
    status: order.status,
    kinds: [...new Set(lines.map((line) => line.serviceType))],
    count: lines.reduce((sum, line) => sum + line.qty, 0),
    from: { name: shop?.name || 'A seller in town', address: shop?.location?.address, ...(from?.lat && { lat: from.lat, lng: from.lng }) },
    area: `${order.shippingAddress.city} ${order.shippingAddress.postalCode}`,
    distanceKm: from?.lat && order.shippingAddress.at?.lat ? roadDistanceKm(from, order.shippingAddress.at) : undefined,
    awayKm: from?.lat && place?.lat ? roadDistanceKm(place, from) : undefined,
    ...(order.cell && { cell: order.cell, hex: edgeOf(order.cell) }),
    online: order.paymentMethod === 'Online',
    accepted: Boolean(order.acceptedAt),
    pay: DELIVERY_PAY + order.tipPrice,
    tip: order.tipPrice,
    collect: cashFor(order),
    slot: order.slot,
    createdAt: order.createdAt,
  };
};
const accepted = (order, shops) => ({
  ...preview(order, shops),
  customer: order.user?.name?.split(' ')[0],
  phone: order.phone,
  to: `${order.shippingAddress.address}, ${order.shippingAddress.city} ${order.shippingAddress.postalCode}`,
  at: order.shippingAddress.at,
  note: order.note,
  items: order.orderItems.filter((line) => !line.gone).map(({ name, qty, choice }) => ({ name, qty, choice })),
});
const welcome = (stay, mine) => ({
  _id: stay._id,
  name: stay.serviceName,
  place: stay.service?.place,
  checkIn: stay.dates.checkIn,
  hour: stay.service?.checkInHour,
  guests: stay.guests,
  pay: WELCOME_PAY,
  ...(mine && { guest: stay.user?.name?.split(' ')[0], phone: stay.user?.phone || '', at: stay.service?.at, directions: stay.service?.directions }),
});

router.get('/', async (req, res) => {
  const { onDuty, skills } = req.captain;
  const welcomes = skills.includes(WELCOME);
  const [mine, open, myStays, openStays, doneToday] = await Promise.all([
    Order.find({ courier: req.user._id, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }).sort({ createdAt: 1 }).populate('user', 'name').lean(),
    onDuty ? Order.find(openOrders(req)).sort({ createdAt: 1 }).limit(100).lean().then((rows) => rows.filter((order) => hasReached(order, req.captain.place))) : [],
    Booking.find({ helper: req.user._id, helperDone: null, status: 'Confirmed' }).sort({ 'dates.checkIn': 1 }).populate('user', 'name phone').populate({ path: 'service', select: 'place checkInHour at +directions' }).lean(),
    onDuty && welcomes ? Booking.find(openWelcomes(req)).sort({ 'dates.checkIn': 1 }).limit(20).populate('service', 'place checkInHour').lean() : [],
    Order.find({ courier: req.user._id, deliveredAt: { $gt: new Date(new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10) + 'T00:00:00+05:30') } }).select('courierPay').lean(),
  ]);
  const shops = await shopsOf([...mine, ...open]);
  const { place, cell } = req.captain;
  const placeOf = (order) => { const at = shops.get(String(order.orderItems[0].product))?.location?.coordinates; return at?.lat ? at : null; };
  const doorOf = (order) => (order.shippingAddress.at?.lat ? order.shippingAddress.at : null);
  // Where the trip already goes: the shops still to collect from, then the doors.
  const trip = [...mine.filter((order) => order.status !== 'Out for delivery').map(placeOf), ...mine.map(doorOf)].filter(Boolean);
  const offers = open.map((order) => {
    const shown = preview(order, shops, place);
    const shop = placeOf(order);
    // Carrying something already, only the detour counts.
    const extraKm = place?.lat && shop && trip.length ? detourKm(place, trip, shop, doorOf(order)) : undefined;
    return { ...shown, extraKm, cost: deliveryCost({ km: extraKm ?? shown.awayKm, readyAt: order.status === 'Placed' && order.readyAt, createdAt: order.createdAt }) };
  }).sort((a, b) => a.cost - b.cost).slice(0, 30);
  res.json({ skills, onDuty, today: { count: doneToday.length, earned: doneToday.reduce((sum, order) => sum + (order.courierPay || 0), 0) }, mine: mine.map((order) => accepted(order, shops)), open: offers, here: place?.lat ? { lat: place.lat, lng: place.lng, cell, hex: cell && edgeOf(cell) } : null, myStays: myStays.map((stay) => welcome(stay, true)), openStays: openStays.map((stay) => welcome(stay)) });
});

const onDuty = (req, res, next) => next(req.captain.onDuty ? undefined : new AppError(409, 'Go on duty to accept orders.'));

/** Whoever accepts first gets it. Three at once is the most anyone can carry. */
router.post('/:id/accept', writeLimiter, validate({ params: idParam }), onDuty, async (req, res) => {
  let order;
  await inTurn([`courier:${req.user._id}`], async (session) => {
    if ((await Order.countDocuments({ courier: req.user._id, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }).session(session)) >= AT_ONCE) throw new AppError(409, `You are carrying ${AT_ONCE} orders. Bring one of them first.`);
    const found = await Order.findById(req.valid.params.id).select('cell createdAt').session(session).lean();
    if (found && !hasReached(found, req.captain.place)) throw new AppError(409, 'This order is offered to partners closer to it first.');
    order = await Order.findOneAndUpdate({ _id: req.valid.params.id, ...openOrders(req) }, { $set: { courier: req.user._id } }, { returnDocument: 'after', session });
    if (!order) throw new AppError(409, 'Someone else took this order, or it was cancelled.');
  });
  await notify(order.user, `${req.user.name.split(' ')[0]} will bring your order with ${order.orderItems[0].name}.`, `/orders/${order._id}`);
  res.status(204).end();
});

/** Gives an order back before it is collected, so nobody waits for someone who is not coming. */
router.post('/:id/release', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findOneAndUpdate({ _id: req.valid.params.id, courier: req.user._id, status: { $in: ['Placed', 'Packed'] } }, { $unset: { courier: 1 } });
  if (!order) throw new AppError(409, 'You can give an order back only before you have collected it.');
  res.status(204).end();
});

const carrying = async (req, status) => {
  const order = await Order.findOne({ _id: req.valid.params.id, courier: req.user._id });
  if (!order) throw new AppError(404, 'We could not find that order.');
  if (order.status !== status) throw new AppError(409, order.status === 'Placed' ? 'The shop is still packing this order.' : `This order is ${order.status.toLowerCase()}.`);
  return order;
};

router.post('/:id/collect', validate({ params: idParam }), async (req, res) => {
  await setStatus(await carrying(req, 'Packed'), 'Out for delivery', req.user, { match: { courier: req.user._id } });
  res.status(204).end();
});

/** At the door: the customer's PIN proves it arrived, and the cash is now with the partner. */
router.post('/:id/deliver', writeLimiter, validate({ params: idParam, body: z.object({ pin: z.string().trim().max(4) }) }), async (req, res) => {
  const order = await carrying(req, 'Out for delivery');
  await checkPin(Order, order, req.valid.body.pin, { wrong: 'That PIN is not right. Ask the customer for the four digits on their order page.', spent: 'Too many wrong PINs. Ask the help desk to check with the customer.' });
  const pay = DELIVERY_PAY + order.tipPrice;
  await setStatus(order, 'Delivered', req.user, { match: { courier: req.user._id }, set: { courierPay: pay, courierCash: cashFor(order) } });
  res.json({ pay, collect: cashFor(order) });
});

router.post('/stays/:id/accept', writeLimiter, validate({ params: idParam }), onDuty, async (req, res) => {
  if (!req.captain.skills.includes(WELCOME)) throw new AppError(403, 'Ask an admin to add stays to your kinds of work.');
  const stay = await Booking.findOneAndUpdate({ _id: req.valid.params.id, ...openWelcomes(req) }, { $set: { helper: req.user._id } });
  if (!stay) throw new AppError(409, 'Someone else is meeting these guests, or the stay was cancelled.');
  await notify(stay.user, `${req.user.name.split(' ')[0]} will meet you at ${stay.serviceName} with the keys.`, '/orders?tab=bookings');
  res.status(204).end();
});

router.post('/stays/:id/release', validate({ params: idParam }), async (req, res) => {
  const stay = await Booking.updateOne({ _id: req.valid.params.id, helper: req.user._id, helperDone: null }, { $unset: { helper: 1 } });
  if (!stay.modifiedCount) throw new AppError(409, 'These guests have already been met.');
  res.status(204).end();
});

/** The guest's PIN shows that they were really met. */
router.post('/stays/:id/done', writeLimiter, validate({ params: idParam, body: z.object({ pin: z.string().trim().max(4) }) }), async (req, res) => {
  const stay = await Booking.findOne({ _id: req.valid.params.id, helper: req.user._id, helperDone: null, status: 'Confirmed' }).lean();
  if (!stay) throw new AppError(404, 'We could not find that arrival.');
  if (stay.dates.checkIn > new Date(Date.now() + 5.5 * 3_600_000)) throw new AppError(409, 'They have not arrived yet. Come back on the day.');
  await checkPin(Booking, stay, req.valid.body.pin, { wrong: 'That PIN is not right. Ask your guest for the four digits in their bookings.', spent: 'Too many wrong PINs. Ask the help desk to check with the guest.' });
  await Booking.updateOne({ _id: stay._id, helper: req.user._id, helperDone: null }, { $set: { helperDone: new Date(), helperPay: WELCOME_PAY } });
  res.json({ pay: WELCOME_PAY });
});

module.exports = router;
module.exports.DELIVERY_SKILLS = [...Object.values(CARRIES), WELCOME];
