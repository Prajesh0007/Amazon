const express = require('express');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const pay = require('../services/payments');
const { notify } = require('../services/notices');
const { validate, z } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { placeOrder, checkout, lineKey } = require('./orders');

/** Turns a payment into its order, once. If the order cannot be placed any more, the money goes back. */
async function finish(payment, paymentId) {
  if (payment.order) return Order.findById(payment.order).select('-idempotencyKey');
  if (payment.state === 'refunded') throw new AppError(409, 'This order could not be placed. Your money is on its way back.');
  const bank = await pay.paidFor(paymentId, payment._id, payment.amount);
  const person = await User.findById(payment.user);
  try {
    if (!person) throw new AppError(409, 'This account is gone.');
    const { order } = await placeOrder(person, payment.body, { paid: { id: paymentId, method: bank.method, prices: new Map(Object.entries(payment.prices)) } });
    // The same checkout was already placed another way, so this money was one time too many.
    if (order.payment?.id !== paymentId) throw new AppError(409, 'This order was already placed.');
    await Payment.updateOne({ _id: payment._id }, { $set: { state: 'placed', order: order._id } });
    return Order.findById(order._id).select('-idempotencyKey');
  } catch (error) {
    if (!error.status) throw error; // Our own trouble. The bank tells us again, and then it can still be placed.
    await pay.owe(`pay:${payment._id}`, paymentId, payment.amount).catch((twice) => { if (twice.code !== 11000) throw twice; });
    await Payment.updateOne({ _id: payment._id }, { $set: { state: 'refunded' } });
    await pay.sendRefunds(paymentId);
    if (person) await notify(person._id, `Your order was not placed. ${error.message} Your ₹${payment.amount.toLocaleString('en-IN')} is on its way back.`, '/orders');
    throw new AppError(409, `${error.message} Your money is on its way back.`);
  }
}

/** Razorpay tells us itself, so an order is placed even if the browser closed after paying. */
const hook = async (req, res) => {
  if (!pay.isHook(req.body, req.get('x-razorpay-signature'))) throw new AppError(400, 'Not signed.');
  const { event, payload } = JSON.parse(req.body);
  const paid = payload?.payment?.entity;
  const payment = event === 'payment.captured' && paid && (await Payment.findById(paid.order_id).lean());
  if (payment) await finish(payment, paid.id).catch((error) => { if (!error.status || error.status >= 500) throw error; });
  res.status(204).end();
};

const router = express.Router();
router.use(protect);

/** Checks the whole order and holds its prices, then opens a payment for exactly that. */
router.post('/', writeLimiter, validate({ body: checkout }), async (req, res) => {
  if (!pay.enabled()) throw new AppError(503, 'Online payment is not switched on yet. Choose cash on delivery.');
  const body = { ...req.valid.body, paymentMethod: 'Online' };
  const { lines, totals } = await placeOrder(req.user, body, { onlyCheck: true });
  if (totals.totalPrice < 1) throw new AppError(409, 'There is nothing left to pay. Choose cash on delivery.');
  const opened = await pay.open(totals.totalPrice, body.idempotencyKey);
  await Payment.create({ _id: opened.id, user: req.user._id, body: { ...body, expectedTotal: totals.totalPrice }, prices: Object.fromEntries(lines.map((line) => [lineKey(line), line.price])), amount: totals.totalPrice });
  res.status(201).json({ key: env.razorpayId, order: opened.id, amount: Math.round(totals.totalPrice * 100), name: req.user.name, email: req.user.email, phone: body.phone });
});

router.post('/done', writeLimiter, validate({ body: z.object({ order: z.string().max(60), payment: z.string().regex(/^pay_\w{4,40}$/), signature: z.string().max(200) }) }), async (req, res) => {
  const { order, payment: id, signature } = req.valid.body;
  const payment = await Payment.findOne({ _id: order, user: req.user._id }).lean();
  if (!payment || !pay.isSigned(order, id, signature)) throw new AppError(400, 'This payment could not be checked. If money left your account, it is matched to your order within a few minutes.');
  res.json(await finish(payment, id));
});

module.exports = router;
module.exports.hook = hook;
