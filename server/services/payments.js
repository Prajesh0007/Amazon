const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const Refund = require('../models/Refund');

/*
 * Online payment through Razorpay: UPI, cards, net banking and wallets. Card numbers are typed into Razorpay's own
 * window and never reach this server, which only learns whether the money arrived.
 */
const enabled = () => Boolean(env.razorpayId && env.razorpaySecret);

const call = async (path, body) => {
  const response = await fetch(env.razorpayUrl + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Basic ${Buffer.from(`${env.razorpayId}:${env.razorpaySecret}`).toString('base64')}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Razorpay answered ${response.status}: ${data.error?.description || ''}`);
  return data;
};

const same = (a, b) => { const [x, y] = [a, b].map((value) => Buffer.from(String(value))); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sign = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
const isSigned = (order, payment, signature) => same(sign(`${order}|${payment}`, env.razorpaySecret), signature);
const isHook = (raw, signature) => Boolean(env.razorpayHook) && same(sign(raw, env.razorpayHook), signature || '');

const unavailable = (error) => { console.error('[pay]', error.message); throw new AppError(502, 'Online payment is not answering. Nothing was charged. Try again, or pay in cash.'); };
const open = (amount, receipt) => call('/orders', { amount: Math.round(amount * 100), currency: 'INR', receipt }).catch(unavailable);
/** The payment as the bank sees it, if it really paid for this order in full. */
const paidFor = async (id, order, amount) => {
  const payment = await call(`/payments/${id}`).catch(unavailable);
  if (payment.order_id !== order || payment.status !== 'captured' || payment.amount !== Math.round(amount * 100)) throw new AppError(409, 'The bank has not confirmed this payment yet. Wait a minute, then look under Orders.');
  return payment;
};

/** Writes a refund down. Give it the session of whatever it belongs to. */
const owe = (_id, payment, amount, session) => (amount > 0 ? Refund.create([{ _id, payment, amount }], { session }) : undefined);

/** Sends every refund still owed. Anything that fails is tried again by the daily job. */
async function sendRefunds(only) {
  for (const refund of await Refund.find({ sentAt: null, ...(only && { payment: only }) }).limit(50).lean()) {
    try {
      // If an earlier try got through without an answer, it is already there.
      const before = await call(`/payments/${refund.payment}/refunds`);
      if (!before.items?.some((row) => row.notes?.ref === refund._id)) await call(`/payments/${refund.payment}/refund`, { amount: Math.round(refund.amount * 100), notes: { ref: refund._id } });
      await Refund.updateOne({ _id: refund._id }, { $set: { sentAt: new Date() } });
    } catch (error) {
      console.error('[refund]', refund._id, error.message);
    }
  }
}

module.exports = { enabled, open, paidFor, isSigned, isHook, owe, sendRefunds };
