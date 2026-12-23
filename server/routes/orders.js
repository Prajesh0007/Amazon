const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const atomically = require('../utils/atomically');
const Refill = require('../models/Refill');
const Prescription = require('../models/Prescription');
const User = require('../models/User');
const { orderTotals, priced, choiceExtra, minutesIn, pointsEarned, stockOf, MAX_TIP } = require('../services/pricing');
const { closedKitchen } = require('../services/kitchens');
const { changePoints } = require('../services/points');
const PointsEntry = require('../models/PointsEntry');
const { notify, tellWaiting } = require('../services/notices');
const { applyOffer } = require('../services/offers');
const { listSlots, slotIsFree } = require('../services/slots');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { addressSchema } = require('./auth');

const router = express.Router();
router.get('/slots', async (req, res) => res.json(await listSlots()));
router.use(protect);

const DELIVERED_TYPES = ['Shopping', 'Food', 'Grocery', 'Pharmacy'];

const items = z
  .array(z.object({ product: objectId, qty: z.coerce.number().int().min(1).max(20, 'You can order up to 20 of one item.'), choice: z.string().trim().max(60).default('') }))
  .min(1, 'Your cart is empty.')
  .max(50, 'An order can hold up to 50 different items.');
const tip = z.coerce.number().min(0).max(MAX_TIP, `A tip can be up to ₹${MAX_TIP}.`).default(0);

const code = z.string().trim().max(20).optional();
const idOf = (value) => String(value).toLowerCase();

/** "M, Navy" has to name one real value for each choice the item offers. */
const choiceIsReal = ({ choices = [] }, choice) => {
  const picked = choice.split(', ');
  return !choices.length || (picked.length === choices.length && choices.every(({ values }, i) => values.includes(picked[i])));
};

/** Looks up every item. The browser sends only ids and quantities; names and prices come from here. */
const priceLines = async (requested) => {
  const wanted = new Map(); // One line per item and choice.
  const quantities = new Map(); // Sizes and colours share the item's stock.
  requested.forEach(({ product, qty, choice }) => {
    const id = idOf(product);
    const key = `${id}|${choice}`;
    wanted.set(key, { id, choice, qty: (wanted.get(key)?.qty || 0) + qty });
    quantities.set(id, (quantities.get(id) || 0) + qty);
  });
  const products = await Product.find({ _id: { $in: [...quantities.keys()] }, isActive: true }).lean();
  const byId = new Map(products.map((p) => [String(p._id), priced(p)]));

  return [...wanted.values()].map(({ id, qty, choice }) => {
    const product = byId.get(id);
    if (!product) throw new AppError(409, 'An item in your cart is no longer sold. Remove it to continue.', { product: id, choice });
    if (!DELIVERED_TYPES.includes(product.serviceType)) throw new AppError(400, `${product.name} is booked from its own page, not from the cart.`, { product: id, choice });
    if (!choiceIsReal(product, choice)) throw new AppError(409, `Choose the ${product.choices.map(({ name }) => name.toLowerCase()).join(' and ')} of ${product.name} on its page.`, { product: id, choice });
    const left = stockOf(product, choice);
    if (left < (product.variants ? qty : quantities.get(id))) {
      throw new AppError(409, left ? `Only ${left} of ${product.name}${product.variants ? `, ${choice}` : ''} left. Lower the quantity to continue.` : `${product.name}${product.variants ? `, ${choice},` : ''} is sold out. Remove it to continue.`, { product: id, choice });
    }
    return { product: product._id, name: product.name, image: product.images?.[0], price: product.price + choiceExtra(product, choice), qty, choice: product.choices?.length ? choice : '', serviceType: product.serviceType, seller: product.seller, minutes: minutesIn(product.timeToDeliver), business: product.business, counted: Boolean(product.variants), needsPrescription: product.needsPrescription };
  });
};

/** Undoes what an order took: the stock, and the packs it used of a prescription. */
const putBack = async (lines, session) => {
  for (const line of lines) {
    const apart = await Product.updateOne({ _id: line.product, 'variants.choice': line.choice }, { $inc: { stock: line.qty, 'variants.$.stock': line.qty } }, { session });
    // A size the seller has since dropped is not counted any more.
    if (!apart.matchedCount) await Product.updateOne({ _id: line.product, variants: { $exists: false } }, { $inc: { stock: line.qty } }, { session });
    if (line.prescription) await Prescription.updateOne({ _id: line.prescription, 'medicines.product': line.product }, { $inc: { 'medicines.$.left': line.qty } }, { session });
  }
};

/** Takes stock item by item. Each step only succeeds if enough is left, so two buyers cannot take the same last one. */
const takeStock = async (lines, session) => {
  for (const line of lines) {
    const result = line.counted
      ? await Product.updateOne({ _id: line.product, isActive: true, variants: { $elemMatch: { choice: line.choice, stock: { $gte: line.qty } } } }, { $inc: { stock: -line.qty, 'variants.$.stock': -line.qty } }, { session })
      : await Product.updateOne({ _id: line.product, isActive: true, variants: { $exists: false }, stock: { $gte: line.qty } }, { $inc: { stock: -line.qty } }, { session });
    if (result.modifiedCount !== 1) throw new AppError(409, `${line.name} just sold out. Your order was not placed.`, { product: String(line.product) });
  }
};

/** A repeated request gets the order it made. A changed one is told about it, so nothing is dropped in silence. */
const sameOrder = (order, { items: requested, tip: wanted }) => {
  const count = (lines) => {
    const totals = {};
    lines.forEach(({ product, qty, choice }) => {
      const id = `${idOf(product)}|${choice || ''}`;
      totals[id] = (totals[id] || 0) + qty;
    });
    return JSON.stringify(Object.entries(totals).sort());
  };
  if (count(order.orderItems) !== count(requested) || order.tipPrice !== Math.round(wanted)) {
    throw new AppError(409, 'Your earlier order from this page was already placed. See it under Orders, then start a new checkout for the rest.');
  }
  return order;
};

const etaOf = (lines, slot) => (slot ? new Date(+slot + 2 * 3_600_000) : new Date(Date.now() + Math.max(...lines.map((line) => line.minutes)) * 60_000));

const covers = (user, line) => ({ user, status: 'approved', until: { $gt: new Date() }, medicines: { $elemMatch: { product: line.product, left: { $gte: line.qty } } } });

/** The name of an item this person has no prescription for, or not for that many packs. */
const prescriptionMissing = async (lines, user) => {
  for (const line of lines.filter(({ needsPrescription }) => needsPrescription)) {
    if (!(await Prescription.exists(covers(user, line)))) return line.name;
  }
  return undefined;
};

router.post('/quote', validate({ body: z.object({ items, tip, code, gift: z.boolean().default(false), usePoints: z.boolean().default(false), slot: z.iso.datetime().optional() }) }), async (req, res) => {
  const { tip: wanted, gift, usePoints } = req.valid.body;
  const lines = await priceLines(req.valid.body.items);
  const { discount, problem } = await applyOffer(req.valid.body.code, lines, req.user._id);
  const { points } = req.user;
  res.json({ lines, closed: await closedKitchen(lines, req.valid.body.slot ? new Date(req.valid.body.slot) : new Date()), offerProblem: problem, prescriptionMissing: await prescriptionMissing(lines, req.user._id), points, eta: etaOf(lines), ...orderTotals(lines, { tip: wanted, discount, gift, points: usePoints ? points : 0 }) });
});

/** Checks, prices and saves an order. Asking twice with the same key gives back the first one. */
async function placeOrder(person, body, { fromCart = true } = {}) {
  const user = person._id;
  const { idempotencyKey, shippingAddress, paymentMethod } = body;
  const findMade = () => Order.findOne({ user, idempotencyKey });
  const already = await findMade();
  if (already) return { order: sameOrder(already, body) };

  const lines = await priceLines(body.items);
  const { discount, offer, problem } = await applyOffer(body.code, lines, user);
  if (problem) {
    // The code may have just been used by this very order, sent twice at the same moment.
    const made = await findMade();
    if (made) return { order: sameOrder(made, body) };
    throw new AppError(409, problem);
  }
  const slot = body.slot && new Date(body.slot);
  if (slot && !(await slotIsFree(slot))) throw new AppError(409, 'That delivery time has just filled up. Choose another one.');
  const closed = await closedKitchen(lines, slot || new Date());
  if (closed) throw new AppError(409, closed);
  const missing = await prescriptionMissing(lines, user);
  if (missing) throw new AppError(409, `${missing} needs a prescription that covers this many packs. Add one on the health page first.`);
  const { gift, usePoints } = body;
  const totals = orderTotals(lines, { tip: body.tip, discount, gift: Boolean(gift), points: usePoints ? person.points : 0 });
  const { expectedTotal } = body;
  if (expectedTotal !== undefined && Math.abs(expectedTotal - totals.totalPrice) >= 0.01) {
    throw new AppError(409, `A price changed while you were here. The total is now ₹${totals.totalPrice.toLocaleString('en-IN')}. Check it and place the order again.`);
  }
  let order;
  try {
    // All of this happens, or none of it. A crash half way cannot lose stock or points.
    await atomically(async (session) => {
      await takeStock(lines, session);
      for (const line of lines.filter(({ needsPrescription }) => needsPrescription)) {
        const used = await Prescription.findOneAndUpdate(covers(user, line), { $inc: { 'medicines.$.left': -line.qty } }, { session }).select('_id').lean();
        if (!used) throw new AppError(409, `Your prescription no longer covers ${line.qty} of ${line.name}.`);
        line.prescription = used._id;
      }
      // The balance is part of the filter, so the same points cannot pay for two orders.
      if (totals.pointsUsed && !(await User.updateOne({ _id: user, points: { $gte: totals.pointsUsed } }, { $inc: { points: -totals.pointsUsed } }, { session })).modifiedCount) {
        throw new AppError(409, 'Your points were just used on another order. Check the total and try again.');
      }
      [order] = await Order.create([{
        user,
        orderItems: lines,
        shippingAddress,
        paymentMethod,
        ...totals,
        offer,
        slot,
        gift,
        eta: etaOf(lines, slot),
        note: body.note,
        statusHistory: [{ status: 'Placed' }],
        idempotencyKey,
      }], { session });
      if (totals.pointsUsed) await PointsEntry.create([{ user, amount: -totals.pointsUsed, reason: 'spent', order: order._id }], { session });
      if (fromCart) await Cart.updateOne({ user }, { $set: { items: [] } }, { session });
      await Refill.updateMany({ user, product: { $in: lines.map((line) => line.product) } }, [{ $set: { nextOn: { $add: ['$$NOW', { $multiply: ['$everyDays', 86_400_000] }] } } }], { updatePipeline: true, session });
    });
  } catch (error) {
    // The same order sent twice at once: this copy lost, whatever it tripped over.
    const made = await findMade();
    if (made) return { order: sameOrder(made, body) };
    if (error.code === 11000) throw new AppError(409, 'You have already used that code.');
    throw error;
  }
  const sellers = new Set(lines.filter((line) => line.seller).map((line) => String(line.seller)));
  await Promise.all([...sellers].map((seller) => notify(seller, 'You have a new order to pack.', '/seller')));
  return { order, isNew: true };
}

router.post(
  '/',
  writeLimiter,
  validate({
    body: z.object({
      items,
      tip,
      code,
      gift: z.object({ message: z.string().trim().max(150, 'A gift message can be at most 150 characters.').default('') }).optional(),
      usePoints: z.boolean().default(false),
      note: z.string().trim().max(200, 'A note can be at most 200 characters.').optional(),
      slot: z.iso.datetime().optional(),
      shippingAddress: addressSchema,
      paymentMethod: z.enum(['Cash on delivery'], { error: 'Choose how you want to pay.' }),
      expectedTotal: z.number().min(0).optional(),
      idempotencyKey: z.uuid(),
    }),
  }),
  async (req, res) => {
    const { order, isNew } = await placeOrder(req.user, req.valid.body);
    res.status(isNew ? 201 : 200).json(order);
  },
);

/** Whether this person has had this item delivered, which lets them add photos to a review. */
router.get('/received', validate({ query: z.object({ product: objectId }) }), async (req, res) => res.json({ received: Boolean(await Order.exists({ user: req.user._id, status: 'Delivered', 'orderItems.product': req.valid.query.product })) }));

router.get('/myorders', async (req, res) => {
  res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).select('-idempotencyKey').lean());
});

/** What this person bought before, newest first, as it is sold today. */
router.get('/bought', async (req, res) => {
  const orders = await Order.find({ user: req.user._id, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(50).select('orderItems.product').lean();
  const ids = [...new Set(orders.flatMap((order) => order.orderItems.map((line) => String(line.product))))].slice(0, 20);
  const products = await Product.find({ _id: { $in: ids }, isActive: true }).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));
  res.json(ids.map((id) => byId.get(id)).filter(Boolean).slice(0, 10).map(priced));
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

const NEWS = { Packed: 'is packed', 'Out for delivery': 'is on its way', Delivered: 'has arrived', Cancelled: 'was cancelled', Returned: 'has been returned' };

/** Moves an order on. Its stock, packs and points move with it, or nothing does. */
const setStatus = async (order, status, by, { match = {}, set = {} } = {}) => {
  const changes = { status, ...set };
  if (status === 'Delivered') Object.assign(changes, { deliveredAt: new Date(), isPaid: true, paidAt: new Date(), pointsEarned: pointsEarned(order.itemsPrice - order.discount) });
  const back = status === 'Cancelled' || status === 'Returned';
  let updated;
  await atomically(async (session) => {
    // Matching on the old status means two people pressing at once cannot both succeed.
    updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status, ...match }, { $set: changes, $push: { statusHistory: { status } }, ...(status === 'Cancelled' && { $unset: { offer: 1 } }) }, { returnDocument: 'after', session }).select('-idempotencyKey');
    if (!updated) throw new AppError(409, 'This order just changed. Refresh and try again.');
    if (back) await putBack(updated.orderItems, session);
    // Points come with a delivery. A cancelled or returned order gives back what was spent and takes back what it earned.
    const points = status === 'Delivered' ? updated.pointsEarned : back ? updated.pointsUsed - updated.pointsEarned : 0;
    await changePoints(order.user, points, status === 'Delivered' ? 'earned' : 'returned', { order: order._id }, session);
  });
  if (back) await Promise.all(updated.orderItems.map((line) => tellWaiting(line.product)));
  if (String(order.user) !== String(by._id)) await notify(order.user, `Your order with ${order.orderItems[0].name} ${NEWS[status]}.`, `/orders/${order._id}`);
  return updated;
};

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findOne({ _id: req.valid.params.id, user: req.user._id });
  if (!order) throw new AppError(404, 'We could not find that order.');
  if (!Order.ORDER_FLOW[order.status].includes('Cancelled')) throw new AppError(409, `This order is ${order.status.toLowerCase()} and can no longer be cancelled.`);
  res.json(await setStatus(order, 'Cancelled', req.user));
});

router.patch('/:id/status', validate({ params: idParam, body: z.object({ status: z.enum(Order.ORDER_STATUSES) }) }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id);
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user))) throw new AppError(404, 'We could not find that order.');
  const { status } = req.valid.body;
  if (!Order.ORDER_FLOW[order.status].includes(status)) throw new AppError(409, `An order that is ${order.status.toLowerCase()} cannot become ${status.toLowerCase()}.`);
  const updated = await setStatus(order, status, req.user);
  if (req.user.role === 'admin') {
    await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'order.status', target: String(order._id), detail: `${order.status} to ${status}` });
  }
  res.json(updated);
});

const RETURN_DAYS = 7;

router.post('/:id/return', validate({ params: idParam, body: z.object({ reason: text(5, 300, 'The reason') }) }), async (req, res) => {
  // Food, groceries and medicine cannot be sold again, so only things from the shopping centre come back.
  const order = await Order.findOneAndUpdate(
    { _id: req.valid.params.id, user: req.user._id, status: 'Delivered', deliveredAt: { $gt: new Date(Date.now() - RETURN_DAYS * 86_400_000) }, 'returnRequest.status': null, 'orderItems.serviceType': { $not: { $in: ['Food', 'Grocery', 'Pharmacy'] } } },
    { $set: { returnRequest: { reason: req.valid.body.reason, at: new Date(), status: 'asked' } } },
    { returnDocument: 'after' },
  ).select('-idempotencyKey');
  if (!order) throw new AppError(409, `You can ask once to return shopping items, within ${RETURN_DAYS} days of getting them.`);
  res.json(order);
});

router.patch('/:id/return', validate({ params: idParam, body: z.object({ accept: z.boolean() }) }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id);
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user))) throw new AppError(404, 'We could not find that order.');
  const { accept } = req.valid.body;
  const asked = { 'returnRequest.status': 'asked' };
  if (order.returnRequest?.status !== 'asked') throw new AppError(409, 'This return has already been decided.');
  if (accept) await setStatus(order, 'Returned', req.user, { match: asked, set: { 'returnRequest.status': 'accepted', isPaid: false } });
  else if (!(await Order.updateOne({ _id: order._id, ...asked }, { $set: { 'returnRequest.status': 'declined' } })).modifiedCount) throw new AppError(409, 'This return has already been decided.');
  else await notify(order.user, `The return of ${order.orderItems[0].name} was not accepted.`, `/orders/${order._id}`);
  if (req.user.role === 'admin') await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'order.return', target: String(order._id), detail: accept ? 'accepted' : 'declined' });
  res.json(await Order.findById(order._id).select('-idempotencyKey'));
});

module.exports = router;
module.exports.placeOrder = placeOrder;
module.exports.items = items;
