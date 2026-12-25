const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const AppError = require('../utils/AppError');
const { validate, z, spot, text, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { productBody, imageUrl } = require('./products');
const Business = require('../models/Business');
const Table = require('../models/Table');
const Booking = require('../models/Booking');
const Question = require('../models/Question');
const { nightList } = require('../services/pricing');
const { statement } = require('../services/payouts');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { tellWaiting } = require('../services/notices');

// Medicines are sold only by the town's own pharmacy, where the prescription rule is set.
const listing = productBody.extend({ serviceType: z.enum(['Shopping', 'Food', 'Grocery', 'Stay'], { error: 'Choose one of the shops sellers can use.' }).optional(),
  stock: productBody.shape.stock.optional(), // Not needed when each combination has its own.
  variants: z.array(z.object({ choice: z.string().trim().min(1).max(80), stock: z.number().int().min(0).max(100_000) })).max(40, 'Count up to 40 combinations apart.').optional(),
  cancelDays: z.number().int().min(0).max(14).optional(),
});

/** Every way to combine the choices, written as orders write them: "M, Navy". */
const combine = (choices) => choices.reduce((all, { values }) => all.flatMap((start) => values.map((value) => (start ? `${start}, ${value}` : value))), ['']);
/** With stock for each combination, the total follows from it. */
const countApart = (body, before) => {
  if (!body.variants) {
    if (!before && body.stock === undefined) throw new AppError(400, 'Enter how many you have.');
    if (before?.variants && body.stock !== undefined && !body.choices) throw new AppError(400, 'Set the stock of each combination instead.');
    return body.choices && before?.variants ? { variants: 1 } : undefined;
  }
  const wanted = combine(body.choices || before?.choices || []);
  const given = new Set(body.variants.map(({ choice }) => choice));
  if (given.size !== body.variants.length || given.size !== wanted.length || !wanted.every((choice) => given.has(choice))) throw new AppError(400, 'Give the stock of every combination once.');
  body.stock = body.variants.reduce((sum, { stock }) => sum + stock, 0);
  return undefined;
};

const inTurn = require('../utils/inTurn');
const StayNight = require('../models/StayNight');

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

const router = express.Router();
router.use(protect, requireRole('seller'));

const SOLD = { $nin: ['Cancelled', 'Returned'] };
/** On sale, waiting to be looked at, or declined. Removed listings are none of these. */
const mine = (req) => ({ seller: req.user._id, $or: [{ isActive: true }, { review: { $exists: true } }] });
/** Only the names count: an extra can change its price without another look. */
const shape = (choices) => JSON.stringify((choices || []).map(({ name, values }) => [name, values]));
// Changing what an item is means another look. Its price, stock and sizes can change freely.
const LOOKED_AT = ['name', 'description', 'category', 'brand', 'serviceType', 'images', 'place', 'allergens', 'kcal', 'protein', 'at', 'rules', 'directions'];

router.get('/summary', async (req, res) => {
  const [listings, soldOut, week, [sales]] = await Promise.all([
    Product.countDocuments(mine(req)),
    Product.countDocuments({ ...mine(req), stock: 0 }),
    Order.aggregate([
      { $match: { 'orderItems.seller': req.user._id, status: SOLD, createdAt: { $gte: weekAgo() } } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': req.user._id, 'orderItems.gone': null } },
      { $group: { _id: byDay('$createdAt'), revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } } } },
    ]),
    Order.aggregate([
      { $match: { 'orderItems.seller': req.user._id, status: SOLD } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': req.user._id, 'orderItems.gone': null } },
      { $group: { _id: null, units: { $sum: '$orderItems.qty' }, revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } }, orders: { $addToSet: '$_id' } } },
    ]),
  ]);
  res.json({ daily: lastDays({ sales: week }), listings, soldOut, units: sales?.units || 0, revenue: sales?.revenue || 0, orders: sales?.orders.length || 0 });
});

/** Who is coming to this host's places, soonest first. */
router.get('/bookings', async (req, res) => {
  const stays = await Product.find({ seller: req.user._id, serviceType: 'Stay' }).distinct('_id');
  const bookings = await Booking.find({ service: { $in: stays }, 'dates.checkOut': { $gte: new Date() } }).sort({ 'dates.checkIn': 1 }).limit(100).populate('user', 'name phone').lean();
  res.json(bookings.map(({ _id, serviceName, status, dates, nights, guests, totalPrice, user }) => ({ _id, serviceName, status, dates, nights, guests, totalPrice, guest: user?.name, phone: user?.phone })));
});

const restaurantBody = z.object({
  name: text(3, 60, 'The name'),
  description: text(10, 500, 'The description'),
  tags: z.array(z.string().trim().min(2).max(30)).min(1, 'Say what you cook, such as Biryani.').max(6),
  photo: imageUrl,
  address: text(5, 200, 'The address'),
  at: spot.optional(),
  opens: z.number().int().min(0).max(23),
  closes: z.number().int().min(1).max(24),
  avgCostForTwo: z.number().int().min(50, 'Enter what two people pay, at least ₹50.').max(20_000),
  minutes: z.number().int().min(5).max(180),
  seats: z.number().int().min(0).max(500).default(0),
  closed: z.boolean().default(false),
}).refine((v) => v.opens < v.closes, { path: ['closes'], message: 'It has to close after it opens.' });

router.get('/restaurant', async (req, res) => res.json(await Business.findOne({ owner: req.user._id }).lean()));

/** Opens a restaurant, or changes it. A new name, photo or description is looked at again. Hours and prices count at once. */
router.put('/restaurant', writeLimiter, validate({ body: restaurantBody }), async (req, res) => {
  const { address, at, opens, closes, minutes, ...rest } = req.valid.body;
  const owner = req.user._id;
  const before = await Business.findOne({ owner }).lean();
  // Nobody can pass for a restaurant that is already here.
  if (await Business.exists({ _id: { $ne: before?._id }, name: rest.name }).collation({ locale: 'en', strength: 2 })) throw new AppError(409, 'There is already a shop with that name. Choose another one.');
  const again = !before || before.review || ['name', 'description', 'photo'].some((field) => rest[field] !== before[field]) || String(rest.tags) !== String(before.tags) || address !== before.location?.address;
  const saved = await Business.findOneAndUpdate({ owner }, {
    $set: { ...rest, businessType: 'Restaurant', hours: { opens, closes }, avgDeliveryTime: `${minutes} mins`, location: { address, coordinates: at }, ...(again && { review: 'waiting' }) },
  }, { upsert: true, returnDocument: 'after', runValidators: true }).catch((error) => { throw error.code === 11000 ? new AppError(409, 'Your restaurant is being saved already. Refresh and look again.') : error; });
  // Dishes from before there was a restaurant join it. All but those with a time of their own arrive as fast as it says.
  await Product.updateMany({ seller: owner, serviceType: 'Food', business: null }, { $set: { business: saved._id } });
  await Product.updateMany({ business: saved._id, timeToDeliver: { $in: [before?.avgDeliveryTime, '2 to 4 days'] } }, { $set: { timeToDeliver: saved.avgDeliveryTime } });
  res.json(saved);
});

/** Who is coming to eat. */
router.get('/tables', async (req, res) => {
  const restaurant = await Business.findOne({ owner: req.user._id }).select('_id').lean();
  res.json(restaurant ? await Table.find({ kitchen: restaurant._id, status: 'Booked', at: { $gt: new Date(Date.now() - 2 * 3_600_000) } }).sort({ at: 1 }).limit(100).populate('user', 'name').lean() : []);
});

router.get('/questions', async (req, res) => {
  const products = await Product.find(mine(req)).distinct('_id');
  res.json(await Question.find({ product: { $in: products }, isAnswered: false }).sort({ createdAt: 1 }).limit(50).select('-user').populate('product', 'name').lean());
});

router.get('/products', async (req, res) => res.json(await Product.find(mine(req)).select('+directions').sort({ createdAt: -1 }).limit(200).lean()));

router.post('/products', writeLimiter, validate({ body: listing }), async (req, res) => {
  const { serviceType, place, maxGuests } = req.valid.body;
  if (serviceType === 'Stay' && !(place && maxGuests)) throw new AppError(400, 'Say where the place is and how many people it sleeps.');
  countApart(req.valid.body);
  // A dish goes on the menu of its cook's own restaurant.
  const restaurant = serviceType === 'Food' ? await Business.findOne({ owner: req.user._id }).select('avgDeliveryTime').lean() : null;
  const product = await Product.create({ ...(restaurant && { timeToDeliver: restaurant.avgDeliveryTime }), ...req.valid.body, seller: req.user._id, business: restaurant?._id, isActive: false, review: 'waiting' });
  res.status(201).json(product);
});

// The seller id is part of the filter, so another seller's product simply is not found.
router.put('/products/:id', validate({ params: idParam, body: listing.partial().extend({ stockWas: z.number().int().min(0).optional() }) }), async (req, res) => {
  const { stockWas, ...changes } = req.valid.body;
  const own = { _id: req.valid.params.id, ...mine(req) };
  const before = await Product.findOne(own).select('+directions').lean();
  if (!before) throw new AppError(404, 'We could not find that listing.');
  const again = before.review || LOOKED_AT.some((field) => field in changes && JSON.stringify(changes[field] ?? '') !== JSON.stringify(before[field] ?? '')) || ('choices' in changes && shape(changes.choices) !== shape(before.choices));
  const drop = countApart(changes, before);
  if (again) Object.assign(changes, { isActive: false, review: 'waiting' });
  // Stock is set only if none was sold since the form was opened, so a sale is never undone.
  let product;
  await inTurn([`stay:${before._id}`], async (session) => {
    const lost = before.serviceType === 'Stay' && changes.stock !== undefined && (await StayNight.findOne({ product: before._id, night: { $gte: today() }, booked: { $gt: changes.stock } }).sort({ booked: -1 }).session(session).lean());
    if (lost) throw new AppError(409, `Guests have booked ${lost.booked} rooms on ${lost.night}, so you need at least that many.`);
    product = await Product.findOneAndUpdate({ ...own, ...(stockWas !== undefined && { stock: stockWas }) }, { $set: changes, ...(drop && { $unset: drop }) }, { returnDocument: 'after', runValidators: true, session });
  });
  if (!product) throw new AppError(409, 'Some were sold while you were editing. Close this, open the listing again and set the stock.');
  await tellWaiting(product._id);
  res.json(product);
});

router.delete('/products/:id', validate({ params: idParam }), async (req, res) => {
  const product = await Product.findOneAndUpdate({ _id: req.valid.params.id, ...mine(req) }, { $set: { isActive: false }, $unset: { review: 1 } });
  if (!product) throw new AppError(404, 'We could not find that listing.');
  res.status(204).end();
});

router.get('/orders', async (req, res) => {
  const orders = await Order.find({ 'orderItems.seller': req.user._id }).sort({ createdAt: -1 }).limit(50).populate('courier', 'name').lean();
  res.json(
    orders.map((order) => {
      const items = order.orderItems.filter((line) => String(line.seller) === String(req.user._id));
      const canUpdate = items.length === order.orderItems.length;
      return {
        _id: order._id,
        status: order.status,
        createdAt: order.createdAt,
        items,
        phone: canUpdate ? order.phone : undefined,
        itemsTotal: items.filter((line) => !line.gone).reduce((sum, line) => sum + line.price * line.qty, 0),
        canUpdate,
        note: order.note,
        slot: order.slot,
        gift: order.giftPrice ? order.gift?.message || '' : undefined,
        returnRequest: canUpdate ? order.returnRequest : undefined,
        // Only the seller who ships the whole order needs the street address.
        shipTo: canUpdate ? order.shippingAddress : { city: order.shippingAddress.city, postalCode: order.shippingAddress.postalCode },
        acceptedAt: order.acceptedAt,
        partner: order.courier?.name.split(' ')[0],
        next: canUpdate ? Order.ORDER_FLOW[order.status].filter((status) => status !== 'Cancelled' && !(order.courier && status !== 'Packed')) : [],
      };
    }),
  );
});

/** Nights a host keeps free. Guests who have already booked them still come. */
router.put('/products/:id/blocked', validate({ params: idParam, body: z.object({ from: z.iso.date(), to: z.iso.date(), blocked: z.boolean() }) }), async (req, res) => {
  const { from, to, blocked } = req.valid.body;
  const count = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (count < 1 || count > 90) throw new AppError(400, 'Choose between 1 and 90 nights.');
  const nights = nightList(new Date(from), count);
  const { id } = req.valid.params;
  let next;
  await inTurn([`stay:${id}`], async (session) => {
    const stay = await Product.findOne({ _id: id, ...mine(req), serviceType: 'Stay' }).select('blocked').session(session).lean();
    if (!stay) throw new AppError(404, 'We could not find that place.');
    const kept = (stay.blocked || []).filter((night) => night >= today() && !nights.includes(night));
    next = [...kept, ...(blocked ? nights : [])].sort();
    await Product.updateOne({ _id: id }, next.length ? { $set: { blocked: next } } : { $unset: { blocked: 1 } }, { session });
  });
  res.json({ blocked: next });
});

router.get('/payouts', async (req, res) => res.json(await statement('seller', req.user._id)));

module.exports = router;
