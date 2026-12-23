const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const { orderTotals, MAX_TIP } = require('../services/pricing');
const { validate, z, objectId, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { addressSchema } = require('./auth');

const router = express.Router();
router.use(protect);

const DELIVERED_TYPES = ['Shopping', 'Food', 'Grocery', 'Pharmacy'];

const items = z
  .array(z.object({ product: objectId, qty: z.coerce.number().int().min(1).max(20, 'You can order up to 20 of one item.') }))
  .min(1, 'Your cart is empty.')
  .max(50, 'An order can hold up to 50 different items.');
const tip = z.coerce.number().min(0).max(MAX_TIP, `A tip can be up to ₹${MAX_TIP}.`).default(0);

/** Looks up every item. The browser sends only ids and quantities; names and prices come from here. */
const priceLines = async (requested) => {
  const quantities = new Map();
  requested.forEach(({ product, qty }) => quantities.set(product, (quantities.get(product) || 0) + qty));
  const products = await Product.find({ _id: { $in: [...quantities.keys()] }, isActive: true }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  return [...quantities].map(([id, qty]) => {
    const product = byId.get(id);
    if (!product) throw new AppError(409, 'An item in your cart is no longer sold. Remove it to continue.', { product: id });
    if (!DELIVERED_TYPES.includes(product.serviceType)) throw new AppError(400, `${product.name} is booked from its own page, not from the cart.`, { product: id });
    if (product.stock < qty) {
      throw new AppError(409, product.stock ? `Only ${product.stock} of ${product.name} left. Lower the quantity to continue.` : `${product.name} is sold out. Remove it to continue.`, { product: id });
    }
    return { product: product._id, name: product.name, image: product.images?.[0], price: product.price, qty, serviceType: product.serviceType, seller: product.seller?.id };
  });
};

const putBack = (lines) => Promise.all(lines.map((line) => Product.updateOne({ _id: line.product }, { $inc: { stock: line.qty } })));

/** Takes stock item by item. Each step only succeeds if enough is left, so two buyers cannot take the same last one. */
const takeStock = async (lines) => {
  const taken = [];
  for (const line of lines) {
    const result = await Product.updateOne({ _id: line.product, isActive: true, stock: { $gte: line.qty } }, { $inc: { stock: -line.qty } });
    if (result.modifiedCount !== 1) {
      await putBack(taken);
      throw new AppError(409, `${line.name} just sold out. Your order was not placed.`, { product: String(line.product) });
    }
    taken.push(line);
  }
};

/** A repeated request gets the order it made. A changed one is told about it, so nothing is dropped in silence. */
const sameOrder = (order, { items: requested, tip: wanted }) => {
  const count = (lines) => {
    const totals = {};
    lines.forEach(({ product, qty }) => {
      const id = String(product).toLowerCase();
      totals[id] = (totals[id] || 0) + qty;
    });
    return JSON.stringify(Object.entries(totals).sort());
  };
  if (count(order.orderItems) !== count(requested) || order.tipPrice !== Math.round(wanted)) {
    throw new AppError(409, 'Your earlier order from this page was already placed. See it under Orders, then start a new checkout for the rest.');
  }
  return order;
};

router.post('/quote', validate({ body: z.object({ items, tip }) }), async (req, res) => {
  const lines = await priceLines(req.valid.body.items);
  res.json({ lines, ...orderTotals(lines, req.valid.body.tip) });
});

router.post(
  '/',
  writeLimiter,
  validate({
    body: z.object({
      items,
      tip,
      shippingAddress: addressSchema,
      paymentMethod: z.enum(['Cash on delivery'], { error: 'Choose how you want to pay.' }),
      expectedTotal: z.number().min(0).optional(),
      idempotencyKey: z.uuid(),
    }),
  }),
  async (req, res) => {
    const { idempotencyKey, shippingAddress, paymentMethod } = req.valid.body;
    const already = await Order.findOne({ user: req.user._id, idempotencyKey });
    if (already) return res.json(sameOrder(already, req.valid.body));

    const lines = await priceLines(req.valid.body.items);
    const totals = orderTotals(lines, req.valid.body.tip);
    const { expectedTotal } = req.valid.body;
    if (expectedTotal !== undefined && Math.abs(expectedTotal - totals.totalPrice) >= 0.01) {
      throw new AppError(409, `A price changed while you were here. The total is now ₹${totals.totalPrice.toLocaleString('en-IN')}. Check it and place the order again.`);
    }
    await takeStock(lines);
    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        orderItems: lines,
        shippingAddress,
        paymentMethod,
        ...totals,
        statusHistory: [{ status: 'Placed' }],
        idempotencyKey,
      });
    } catch (error) {
      await putBack(lines);
      if (error.code === 11000) return res.json(sameOrder(await Order.findOne({ user: req.user._id, idempotencyKey }), req.valid.body));
      throw error;
    }
    await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
    return res.status(201).json(order);
  },
);

router.get('/myorders', async (req, res) => {
  res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).select('-idempotencyKey').lean());
});

/** What this person bought before, newest first, as it is sold today. */
router.get('/bought', async (req, res) => {
  const orders = await Order.find({ user: req.user._id, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(50).select('orderItems.product').lean();
  const ids = [...new Set(orders.flatMap((order) => order.orderItems.map((line) => String(line.product))))].slice(0, 20);
  const products = await Product.find({ _id: { $in: ids }, isActive: true }).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  res.json(ids.map((id) => byId.get(id)).filter(Boolean).slice(0, 10));
});

router.get('/', admin, validate({ query: z.object({ status: z.enum(Order.ORDER_STATUSES).optional(), page: z.coerce.number().int().min(1).default(1) }) }), async (req, res) => {
  const { status, page } = req.valid.query;
  const filter = status ? { status } : {};
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).select('-idempotencyKey').populate('user', 'name email').lean(),
  ]);
  res.json({ orders, page, pages: Math.max(1, Math.ceil(total / 20)), total });
});

const sellsEverything = (order, user) => user.role === 'seller' && order.orderItems.every((line) => String(line.seller) === String(user._id));

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id).select('-idempotencyKey');
  const allowed = order && (String(order.user) === String(req.user._id) || req.user.role === 'admin' || sellsEverything(order, req.user));
  // The same answer for "not yours" and "not there", so order ids cannot be probed.
  if (!allowed) throw new AppError(404, 'We could not find that order.');
  res.json(order);
});

const setStatus = async (order, status) => {
  const changes = { status };
  if (status === 'Delivered') Object.assign(changes, { deliveredAt: new Date(), isPaid: true, paidAt: new Date() });
  // Matching on the old status means two people pressing at once cannot both succeed.
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { $set: changes, $push: { statusHistory: { status } } }, { returnDocument: 'after' }).select('-idempotencyKey');
  if (!updated) throw new AppError(409, 'This order just changed. Refresh and try again.');
  if (status === 'Cancelled') await putBack(updated.orderItems);
  return updated;
};

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findOne({ _id: req.valid.params.id, user: req.user._id });
  if (!order) throw new AppError(404, 'We could not find that order.');
  if (!Order.ORDER_FLOW[order.status].includes('Cancelled')) throw new AppError(409, `This order is ${order.status.toLowerCase()} and can no longer be cancelled.`);
  res.json(await setStatus(order, 'Cancelled'));
});

router.patch('/:id/status', validate({ params: idParam, body: z.object({ status: z.enum(Order.ORDER_STATUSES) }) }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id);
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user))) throw new AppError(404, 'We could not find that order.');
  const { status } = req.valid.body;
  if (!Order.ORDER_FLOW[order.status].includes(status)) throw new AppError(409, `An order that is ${order.status.toLowerCase()} cannot become ${status.toLowerCase()}.`);
  const updated = await setStatus(order, status);
  if (req.user.role === 'admin') {
    await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'order.status', target: String(order._id), detail: `${order.status} to ${status}` });
  }
  res.json(updated);
});

module.exports = router;
