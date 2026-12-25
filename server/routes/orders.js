const express = require('express');
const crypto = require('crypto');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const atomically = require('../utils/atomically');
const Refill = require('../models/Refill');
const Prescription = require('../models/Prescription');
const Business = require('../models/Business');
const User = require('../models/User');
const { orderTotals, priced, choiceExtra, minutesIn, pointsEarned, roadDistanceKm, stockOf, taxRate, withTax, MAX_TIP } = require('../services/pricing');
const { hasHad } = require('../services/reviews');
const { closedKitchen } = require('../services/kitchens');
const { changePoints } = require('../services/points');
const PointsEntry = require('../models/PointsEntry');
const { notify, tellWaiting } = require('../services/notices');
const { applyOffer } = require('../services/offers');
const pay = require('../services/payments');
const { cellOf } = require('../services/dispatch');
const { listSlots, slotIsFree } = require('../services/slots');
const { validate, z, spot, objectId, text, idParam } = require('../middleware/validate');
const checkPin = require('../utils/checkPin');
const inTurn = require('../utils/inTurn');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { addressSchema } = require('./auth');

const router = express.Router();
router.get('/slots', async (req, res) => res.json(await listSlots()));
router.use(protect);

// What can come in one delivery. Hot food does not wait for a parcel.
const PART = { Food: 'food', Grocery: 'home', Pharmacy: 'home', Shopping: 'shopping' };
const DELIVERED_TYPES = Object.keys(PART);
const MAX_OPEN = 5;

const items = z
  .array(z.object({ product: objectId, qty: z.coerce.number().int().min(1).max(20, 'You can order up to 20 of one item.'), choice: z.string().trim().max(60).default('') }))
  .min(1, 'Your cart is empty.')
  .max(50, 'An order can hold up to 50 different items.');
const tip = z.coerce.number().min(0).max(MAX_TIP, `A tip can be up to ₹${MAX_TIP}.`).default(0);

const code = z.string().trim().max(20).optional();
const phone = z.string({ error: 'Enter a phone number.' }).transform((value) => value.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number, so the driver can call.'));
const idOf = (value) => String(value).toLowerCase();

/** "M, Navy" has to name one real value for each choice the item offers. */
const choiceIsReal = ({ choices = [] }, choice) => {
  const picked = choice.split(', ');
  return !choices.length || (picked.length === choices.length && choices.every(({ values }, i) => values.includes(picked[i])));
};

/** Looks up every item. The browser sends only ids and quantities; names and prices come from here. */
const lineKey = ({ product, choice }) => `${idOf(product)}|${choice || ''}`.replace(/\./g, '\uff0e'); // A map in MongoDB cannot have dots in its names.
const priceLines = async (requested, held) => {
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

  if (new Set([...byId.values()].map((product) => PART[product.serviceType]).filter(Boolean)).size > 1) throw new AppError(409, 'Food, shopping, and groceries with medicine arrive at different times. Check them out one after the other.');
  return [...wanted.values()].map(({ id, qty, choice }) => {
    const product = byId.get(id);
    if (!product) throw new AppError(409, 'An item in your cart is no longer sold. Remove it to continue.', { product: id, choice });
    if (!DELIVERED_TYPES.includes(product.serviceType)) throw new AppError(400, `${product.name} is booked from its own page, not from the cart.`, { product: id, choice });
    if (!choiceIsReal(product, choice)) throw new AppError(409, `Choose the ${product.choices.map(({ name }) => name.toLowerCase()).join(' and ')} of ${product.name} on its page.`, { product: id, choice });
    const left = stockOf(product, choice);
    if (left < (product.variants ? qty : quantities.get(id))) {
      throw new AppError(409, left ? `Only ${left} of ${product.name}${product.variants ? `, ${choice}` : ''} left. Lower the quantity to continue.` : `${product.name}${product.variants ? `, ${choice},` : ''} is sold out. Remove it to continue.`, { product: id, choice });
    }
    return { rate: taxRate(product), product: product._id, name: product.name, image: product.images?.[0], price: held?.get(lineKey({ product: id, choice })) ?? product.price + choiceExtra(product, choice), usual: product.usual && product.usual + choiceExtra(product, choice), rush: product.rush, qty, choice: product.choices?.length ? choice : '', serviceType: product.serviceType, seller: product.seller, minutes: minutesIn(product.timeToDeliver), business: product.business, counted: Boolean(product.variants), needsPrescription: product.needsPrescription };
  });
};

/** Undoes what an order took: the stock, and the packs it used of a prescription. */
const putBack = async (lines, session) => {
  for (const line of lines.filter(({ gone }) => !gone)) {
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
  const found = await priceLines(req.valid.body.items);
  const { discount, problem } = await applyOffer(req.valid.body.code, found, req.user._id);
  const lines = withTax(found, discount);
  const { points } = req.user;
  res.json({ lines, closed: await closedKitchen(lines, req.valid.body.slot ? new Date(req.valid.body.slot) : new Date()), offerProblem: problem, prescriptionMissing: await prescriptionMissing(lines, req.user._id), points, eta: etaOf(lines), ...orderTotals(lines, { tip: wanted, discount, gift, points: usePoints ? points : 0 }) });
});

/** Checks, prices and saves an order. Asking twice with the same key gives back the first one. */
async function placeOrder(person, body, { fromCart = true, upTo = Infinity, paid, onlyCheck = false } = {}) {
  const user = person._id;
  const { idempotencyKey, shippingAddress, paymentMethod } = body;
  const findMade = () => Order.findOne({ user, idempotencyKey });
  const already = await findMade();
  if (already) return { order: sameOrder(already, body) };

  const found = await priceLines(body.items, paid?.prices);
  if (found.some((line) => String(line.seller) === String(user))) throw new AppError(409, 'You cannot buy your own listing.');
  const { discount, offer, problem } = await applyOffer(body.code, found, user, body.phone);
  const lines = withTax(found, discount);
  if (problem) {
    // The code may have just been used by this very order, sent twice at the same moment.
    const made = await findMade();
    if (made) return { order: sameOrder(made, body) };
    throw new AppError(409, problem);
  }
  const slot = body.slot && new Date(body.slot);
  if (slot && lines.some((line) => line.serviceType === 'Food')) throw new AppError(409, 'Food is cooked when you order it and comes straight away, so it has no delivery time to choose.');
  const closed = await closedKitchen(lines, slot || new Date());
  if (closed) throw new AppError(409, closed);
  const missing = await prescriptionMissing(lines, user);
  if (missing) throw new AppError(409, `${missing} needs a prescription that covers this many packs. Add one on the health page first.`);
  const { gift, usePoints } = body;
  const totals = orderTotals(lines, { tip: body.tip, discount, gift: Boolean(gift), points: usePoints ? person.points : 0 });
  const { expectedTotal } = body;
  if (totals.itemsPrice > upTo) throw new AppError(409, `The same items now come to ₹${totals.itemsPrice.toLocaleString('en-IN')}, much more than before. Order them yourself if that is fine.`);
  if (expectedTotal !== undefined && Math.abs(expectedTotal - totals.totalPrice) >= 0.01) {
    throw new AppError(409, `A price changed while you were here. The total is now ₹${totals.totalPrice.toLocaleString('en-IN')}. Check it and place the order again.`);
  }
  if (onlyCheck) return { lines, totals };
  const shop = lines[0].business && (await Business.findById(lines[0].business).select('location').lean());
  let order;
  try {
    // All of this happens, or none of it. A crash half way cannot lose stock or points.
    await inTurn([`user:${user}`, ...(slot ? [`slot:${+slot}`] : [])], async (session) => {
      if ((await Order.countDocuments({ user, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }).session(session)) >= MAX_OPEN) throw new AppError(409, `You have ${MAX_OPEN} orders on the way. Wait for one to arrive before placing another.`);
      if (slot && !(await slotIsFree(slot, session))) throw new AppError(409, 'That delivery time has just filled up. Choose another one.');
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
        cell: cellOf(shop?.location?.coordinates),
        shippingAddress,
        phone: body.phone,
        pin: String(crypto.randomInt(10_000)).padStart(4, '0'),
        paymentMethod,
        ...(paid && { payment: { id: paid.id, method: paid.method }, isPaid: true, paidAt: new Date() }),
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
      if (fromCart) await Cart.updateOne({ user }, { $pull: { items: { product: { $in: lines.map((line) => line.product) } } } }, { session });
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
  const desk = lines[0].serviceType === 'Food' ? ['You have a new order. Accept it so cooking can start.', '/business/desk'] : ['You have a new order to pack.', '/business/desk'];
  await Promise.all([...sellers].map((seller) => notify(seller, ...desk)));
  return { order, isNew: true };
}

const checkout = z.object({
      items,
      tip,
      code,
      gift: z.object({ message: z.string().trim().max(150, 'A gift message can be at most 150 characters.').default('') }).optional(),
      usePoints: z.boolean().default(false),
      note: z.string().trim().max(200, 'A note can be at most 200 characters.').optional(),
      slot: z.iso.datetime().optional(),
      shippingAddress: addressSchema,
      phone,
      paymentMethod: z.enum(['Cash on delivery'], { error: 'Choose how you want to pay.' }),
      expectedTotal: z.number().min(0).optional(),
      idempotencyKey: z.uuid(),
});

// An order paid online comes through pay.js, once the money is there.
router.post('/', writeLimiter, validate({ body: checkout }), async (req, res) => {
  const { order, isNew } = await placeOrder(req.user, req.valid.body);
  res.status(isNew ? 201 : 200).json(order);
});

/** Whether this person may review something. */
router.get('/received', validate({ query: z.object({ product: objectId }) }), async (req, res) => res.json({ received: await hasHad(req.user._id, req.valid.query.product) }));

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

router.get('/', admin, validate({ query: z.object({ status: z.enum(Order.ORDER_STATUSES).optional(), service: z.enum(Product.SERVICE_TYPES).optional(), page: z.coerce.number().int().min(1).default(1) }) }), async (req, res) => {
  const { status, service, page } = req.valid.query;
  const filter = { ...(status && { status }), ...(service && { 'orderItems.serviceType': service }) };
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).select('-idempotencyKey -pin').populate('user', 'name email').populate('courier', 'name').lean(),
  ]);
  res.json({ orders, page, pages: Math.max(1, Math.ceil(total / 20)), total });
});

const sellsEverything = (order, user) => user.role === 'seller' && order.orderItems.every((line) => String(line.seller) === String(user._id));

/** The PIN is for the customer's eyes only. */
const forEyes = (order, viewer) => {
  const { pin, ...rest } = order.toObject();
  return String(order.user) === String(viewer._id) ? { ...rest, pin } : rest;
};

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id).select('-idempotencyKey');
  const allowed = order && (String(order.user) === String(req.user._id) || req.user.role === 'admin' || sellsEverything(order, req.user));
  // The same answer for "not yours" and "not there", so order ids cannot be probed.
  if (!allowed) throw new AppError(404, 'We could not find that order.');
  const shown = forEyes(order, req.user);
  if (order.courier && order.status !== 'Cancelled') {
    const partner = await User.findById(order.courier).select('name phone').lean();
    // Their number is only shown while there is something to call about.
    shown.bringer = { name: partner?.name.split(' ')[0], phone: ['Delivered', 'Returned'].includes(order.status) ? '' : partner?.phone || '' };
  }
  // Where it comes from, for the map. Only while there is something to follow.
  if (['Placed', 'Packed', 'Out for delivery'].includes(order.status)) {
    const shop = (await Product.findById(order.orderItems[0].product).select('business').populate('business', 'name location').lean())?.business;
    if (shop?.location?.coordinates?.lat) shown.from = { address: shop.name, ...shop.location.coordinates };
  }
  res.json(shown);
});

/** The restaurant or shop says yes, and how long it needs. */
router.post('/:id/accept', writeLimiter, validate({ params: idParam, body: z.object({ minutes: z.number().int().min(5, 'Give at least 5 minutes.').max(120, 'Give at most 2 hours.') }) }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id).lean();
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user))) throw new AppError(404, 'We could not find that order.');
  const eta = order.slot ? order.eta : new Date(Date.now() + (req.valid.body.minutes + (await roadMinutes(order))) * 60_000);
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: 'Placed', acceptedAt: null }, { $set: { acceptedAt: new Date(), readyAt: new Date(Date.now() + req.valid.body.minutes * 60_000), eta } }, { returnDocument: 'after' }).select('-idempotencyKey');
  if (!updated) throw new AppError(409, 'This order was already accepted, or it was cancelled.');
  await notify(order.user, `Your order with ${order.orderItems[0].name} was accepted and is being prepared.`, `/orders/${order._id}`);
  res.json(forEyes(updated, req.user));
});

/** Where the driver is, sent by whoever brings the order. Kept only until it arrives. */
router.put('/:id/location', validate({ params: idParam, body: spot }), async (req, res) => {
  const order = await Order.findOne({ _id: req.valid.params.id, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }).select('orderItems.seller courier status').lean();
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user) || (req.user.role === 'captain' && String(order.courier) === String(req.user._id)))) throw new AppError(404, 'We could not find an order on its way.');
  await Order.updateOne({ _id: order._id, status: order.status }, { $set: { driverAt: { ...req.valid.body, at: new Date() } } });
  res.status(204).end();
});

/** Minutes on the road from the shop to the door, at the pace of a city. */
const roadMinutes = async (order) => {
  const shop = (await Product.findById(order.orderItems[0].product).select('business').populate('business', 'location').lean())?.business;
  const [from, to] = [shop?.location?.coordinates, order.shippingAddress.at];
  return from?.lat && to?.lat ? Math.max(5, Math.round((roadDistanceKm(from, to) / 20) * 60)) : 15;
};

const NEWS = { Packed: 'is packed', 'Out for delivery': 'is on its way', Delivered: 'has arrived', Cancelled: 'was cancelled', Returned: 'has been returned' };

/** Moves an order on. Its stock, packs and points move with it, or nothing does. */
const setStatus = async (order, status, by, { match = {}, set = {} } = {}) => {
  const changes = { status, ...set };
  if (status === 'Packed') changes.acceptedAt = order.acceptedAt || new Date();
  if (status === 'Out for delivery' && !order.slot && order.orderItems[0].serviceType === 'Food') changes.eta = new Date(Date.now() + (await roadMinutes(order)) * 60_000);
  if (status === 'Delivered') Object.assign(changes, { deliveredAt: new Date(), ...(!order.isPaid && { isPaid: true, paidAt: new Date() }), ...(['seller', 'captain'].includes(by.role) && { cashWith: by._id }), pointsEarned: pointsEarned(order.itemsPrice - order.discount) });
  const back = status === 'Cancelled' || status === 'Returned';
  let updated;
  await atomically(async (session) => {
    // Matching on the old status means two people pressing at once cannot both succeed.
    updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status, ...match }, { $set: changes, $push: { statusHistory: { status } }, $unset: { driverAt: 1, ...(status === 'Cancelled' && { offer: 1 }) } }, { returnDocument: 'after', session }).select('-idempotencyKey');
    if (!updated) throw new AppError(409, 'This order just changed. Refresh and try again.');
    if (back) await putBack(updated.orderItems, session);
    if (back && updated.payment?.id) {
      await pay.owe(`order:${order._id}`, updated.payment.id, updated.totalPrice, session);
      await Order.updateOne({ _id: order._id }, { $inc: { refunded: updated.totalPrice } }, { session });
    }
    // Points come with a delivery. A cancelled or returned order gives back what was spent and takes back what it earned.
    const points = status === 'Delivered' ? updated.pointsEarned : back ? updated.pointsUsed - updated.pointsEarned : 0;
    await changePoints(order.user, points, status === 'Delivered' ? 'earned' : 'returned', { order: order._id }, session);
  });
  if (back) await Promise.all(updated.orderItems.map((line) => tellWaiting(line.product)));
  if (back && updated.payment?.id) await pay.sendRefunds(updated.payment.id);
  if (updated.courier && String(updated.courier) !== String(by._id) && ['Packed', 'Cancelled'].includes(status)) await notify(updated.courier, status === 'Packed' ? `An order with ${order.orderItems[0].name} is ready to collect.` : `The order with ${order.orderItems[0].name} was cancelled. You do not have to bring it.`, '/partners/desk');
  if (String(order.user) !== String(by._id)) await notify(order.user, `Your order with ${order.orderItems[0].name} ${NEWS[status]}.`, `/orders/${order._id}`);
  return updated;
};

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  const order = await Order.findOne({ _id: req.valid.params.id, user: req.user._id });
  if (!order) throw new AppError(404, 'We could not find that order.');
  if (!Order.ORDER_FLOW[order.status].includes('Cancelled')) throw new AppError(409, `This order is ${order.status.toLowerCase()} and can no longer be cancelled.`);
  res.json(await setStatus(order, 'Cancelled', req.user));
});

router.patch('/:id/status', validate({ params: idParam, body: z.object({ status: z.enum(Order.ORDER_STATUSES), pin: z.string().trim().max(4).optional() }) }), async (req, res) => {
  const order = await Order.findById(req.valid.params.id);
  if (!order || !(req.user.role === 'admin' || sellsEverything(order, req.user))) throw new AppError(404, 'We could not find that order.');
  const { status } = req.valid.body;
  if (!Order.ORDER_FLOW[order.status].includes(status)) throw new AppError(409, `An order that is ${order.status.toLowerCase()} cannot become ${status.toLowerCase()}.`);
  // The shop packs it, and the partner who accepted it does the rest. An admin can still step in.
  if (order.courier && req.user.role === 'seller' && status !== 'Packed') throw new AppError(409, 'A delivery partner has this order. They collect it and hand it over.');
  // An admin can close an order without the PIN, and that is written down below.
  if (status === 'Delivered' && req.user.role !== 'admin') await checkPin(Order, order, req.valid.body.pin, { wrong: 'That PIN is not right. Ask the customer for the four digits on their order page.', spent: 'Too many wrong PINs. Ask the help desk to check with the customer.' });
  const updated = await setStatus(order, status, req.user);
  if (req.user.role === 'admin') {
    await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'order.status', target: String(order._id), detail: `${order.status} to ${status}` });
  }
  res.json(forEyes(updated, req.user));
});

/** Takes one line out of an order and works the money out again. */
const removeLine = async (order, index, gone, by) => {
  const line = order.orderItems[index];
  if (!line || line.gone) throw new AppError(409, 'That item is not in this order any more.');
  const price = line.price * line.qty;
  const off = Math.round((order.discount * price) / order.itemsPrice);
  const tax = line.tax ?? Math.round((order.taxPrice * price) / order.itemsPrice);
  const due = order.totalPrice - (price - off + tax);
  const pointsBack = Math.max(0, -due); // More was paid in points than the rest costs.
  const earned = order.status === 'Delivered' ? pointsEarned(order.itemsPrice - price - (order.discount - off)) : 0;
  const at = `orderItems.${index}.gone`;
  let updated;
  await atomically(async (session) => {
    updated = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status, totalPrice: order.totalPrice, [at]: null },
      {
        $set: {
          [at]: gone,
          itemsPrice: order.itemsPrice - price,
          discount: order.discount - off,
          taxPrice: order.taxPrice - tax,
          totalPrice: Math.max(0, due),
          pointsUsed: order.pointsUsed - pointsBack,
          pointsEarned: earned,
          refunded: order.refunded + (order.isPaid ? order.totalPrice - Math.max(0, due) : 0),
        },
      },
      { returnDocument: 'after', session },
    ).select('-idempotencyKey');
    if (!updated) throw new AppError(409, 'This order just changed. Refresh and try again.');
    await putBack([line], session);
    if (order.payment?.id) await pay.owe(`order:${order._id}:${index}`, order.payment.id, order.totalPrice - Math.max(0, due), session);
    await changePoints(order.user, pointsBack - (order.pointsEarned - earned), 'returned', { order: order._id }, session);
  });
  await tellWaiting(line.product);
  if (order.payment?.id) await pay.sendRefunds(order.payment.id);
  if (String(order.user) !== String(by._id)) await notify(order.user, `${line.name} was ${gone}.`, `/orders/${order._id}`);
  return updated;
};
const staying = (order) => order.orderItems.map((line, i) => (line.gone ? -1 : i)).filter((i) => i >= 0);

router.post('/:id/items/:index/cancel', validate({ params: idParam.extend({ index: z.coerce.number().int().min(0).max(49) }) }), async (req, res) => {
  const { id, index } = req.valid.params;
  const order = await Order.findOne({ _id: id, user: req.user._id });
  if (!order) throw new AppError(404, 'We could not find that order.');
  if (order.status !== 'Placed') throw new AppError(409, 'This order is already packed. You can still cancel all of it until it leaves.');
  const last = staying(order).length === 1 && staying(order)[0] === index;
  res.json(last ? await setStatus(order, 'Cancelled', req.user) : await removeLine(order, index, 'cancelled', req.user));
});

const RETURN_DAYS = 7;

router.post('/:id/return', validate({ params: idParam, body: z.object({ reason: text(5, 300, 'The reason'), items: z.array(z.number().int().min(0).max(49)).min(1, 'Choose what to send back.').max(50).optional() }) }), async (req, res) => {
  const { reason, items: wanted } = req.valid.body;
  if (wanted) {
    const mine = await Order.findOne({ _id: req.valid.params.id, user: req.user._id }).lean();
    if (!mine || !wanted.every((i) => staying(mine).includes(i))) throw new AppError(400, 'Choose items that are in this order.');
  }
  // Food, groceries and medicine cannot be sold again, so only things from the shopping centre come back.
  const order = await Order.findOneAndUpdate(
    { _id: req.valid.params.id, user: req.user._id, status: 'Delivered', deliveredAt: { $gt: new Date(Date.now() - RETURN_DAYS * 86_400_000) }, 'returnRequest.status': null, 'orderItems.serviceType': { $not: { $in: ['Food', 'Grocery', 'Pharmacy'] } } },
    { $set: { returnRequest: { reason, items: wanted && [...new Set(wanted)], at: new Date(), status: 'asked' } } },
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
  const some = order.returnRequest.items;
  if (accept && some?.length && some.length < staying(order).length) {
    let now = order;
    // Marked as accepted last, so a crash half way can be finished by pressing the button again.
    for (const index of some) if (!now.orderItems[index].gone) now = await removeLine(now, index, 'returned', req.user);
    await Order.updateOne({ _id: order._id, ...asked }, { $set: { 'returnRequest.status': 'accepted' } });
  } else if (accept) await setStatus(order, 'Returned', req.user, { match: asked, set: { 'returnRequest.status': 'accepted', isPaid: false } });
  else if (!(await Order.updateOne({ _id: order._id, ...asked }, { $set: { 'returnRequest.status': 'declined' } })).modifiedCount) throw new AppError(409, 'This return has already been decided.');
  else await notify(order.user, `The return of ${order.orderItems[0].name} was not accepted.`, `/orders/${order._id}`);
  if (req.user.role === 'admin') await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'order.return', target: String(order._id), detail: accept ? 'accepted' : 'declined' });
  res.json(forEyes(await Order.findById(order._id).select('-idempotencyKey'), req.user));
});

module.exports = router;
module.exports.placeOrder = placeOrder;
module.exports.setStatus = setStatus;
module.exports.items = items;
module.exports.checkout = checkout;
module.exports.lineKey = lineKey;
module.exports.phone = phone;
