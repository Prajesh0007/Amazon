const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const AppError = require('../utils/AppError');
const { validate, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { productBody } = require('./products');
const Booking = require('../models/Booking');
const Question = require('../models/Question');
const { weekAgo, byDay, lastDays } = require('../utils/days');
const { tellWaiting } = require('../services/notices');

const router = express.Router();
router.use(protect, requireRole('seller'));

const SOLD = { $nin: ['Cancelled', 'Returned'] };
const mine = (req) => ({ 'seller.id': req.user._id, isActive: true });

router.get('/summary', async (req, res) => {
  const [listings, soldOut, week, [sales]] = await Promise.all([
    Product.countDocuments(mine(req)),
    Product.countDocuments({ ...mine(req), stock: 0 }),
    Order.aggregate([
      { $match: { 'orderItems.seller': req.user._id, status: SOLD, createdAt: { $gte: weekAgo() } } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': req.user._id } },
      { $group: { _id: byDay('$createdAt'), revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } } } },
    ]),
    Order.aggregate([
      { $match: { 'orderItems.seller': req.user._id, status: SOLD } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': req.user._id } },
      { $group: { _id: null, units: { $sum: '$orderItems.qty' }, revenue: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } }, orders: { $addToSet: '$_id' } } },
    ]),
  ]);
  res.json({ daily: lastDays({ sales: week }), listings, soldOut, units: sales?.units || 0, revenue: sales?.revenue || 0, orders: sales?.orders.length || 0 });
});

/** Who is coming to this host's places, soonest first. */
router.get('/bookings', async (req, res) => {
  const stays = await Product.find({ 'seller.id': req.user._id, serviceType: 'Stay' }).distinct('_id');
  const bookings = await Booking.find({ service: { $in: stays }, 'dates.checkOut': { $gte: new Date() } }).sort({ 'dates.checkIn': 1 }).limit(100).populate('user', 'name phone').lean();
  res.json(bookings.map(({ _id, serviceName, status, dates, nights, guests, totalPrice, user }) => ({ _id, serviceName, status, dates, nights, guests, totalPrice, guest: user?.name, phone: user?.phone })));
});

router.get('/questions', async (req, res) => {
  const products = await Product.find(mine(req)).distinct('_id');
  res.json(await Question.find({ product: { $in: products }, isAnswered: false }).sort({ createdAt: 1 }).limit(50).select('-user').populate('product', 'name').lean());
});

router.get('/products', async (req, res) => res.json(await Product.find(mine(req)).sort({ createdAt: -1 }).limit(200).lean()));

router.post('/products', writeLimiter, validate({ body: productBody }), async (req, res) => {
  const { serviceType, place, maxGuests } = req.valid.body;
  if (serviceType === 'Stay' && !(place && maxGuests)) throw new AppError(400, 'Say where the place is and how many people it sleeps.');
  const product = await Product.create({ ...req.valid.body, manufacturer: req.valid.body.brand || req.user.name, seller: { name: req.user.name, id: req.user._id } });
  res.status(201).json(product);
});

// The seller id is part of the filter, so another seller's product simply is not found.
router.put('/products/:id', validate({ params: idParam, body: productBody.partial() }), async (req, res) => {
  const product = await Product.findOneAndUpdate({ _id: req.valid.params.id, ...mine(req) }, { $set: req.valid.body }, { returnDocument: 'after', runValidators: true });
  if (!product) throw new AppError(404, 'We could not find that listing.');
  await tellWaiting(product._id);
  res.json(product);
});

router.delete('/products/:id', validate({ params: idParam }), async (req, res) => {
  const product = await Product.findOneAndUpdate({ _id: req.valid.params.id, ...mine(req) }, { $set: { isActive: false } });
  if (!product) throw new AppError(404, 'We could not find that listing.');
  res.status(204).end();
});

router.get('/orders', async (req, res) => {
  const orders = await Order.find({ 'orderItems.seller': req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json(
    orders.map((order) => {
      const items = order.orderItems.filter((line) => String(line.seller) === String(req.user._id));
      const canUpdate = items.length === order.orderItems.length;
      return {
        _id: order._id,
        status: order.status,
        createdAt: order.createdAt,
        items,
        itemsTotal: items.reduce((sum, line) => sum + line.price * line.qty, 0),
        canUpdate,
        note: order.note,
        slot: order.slot,
        gift: order.giftPrice ? order.gift?.message || '' : undefined,
        returnRequest: canUpdate ? order.returnRequest : undefined,
        // Only the seller who ships the whole order needs the street address.
        shipTo: canUpdate ? order.shippingAddress : { city: order.shippingAddress.city, postalCode: order.shippingAddress.postalCode },
        next: canUpdate ? Order.ORDER_FLOW[order.status].filter((status) => status !== 'Cancelled') : [],
      };
    }),
  );
});

module.exports = router;
