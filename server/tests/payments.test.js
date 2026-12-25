const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { app, request, start, stop, person, product, orderBody } = require('./helpers');
const env = require('../config/env');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Refund = require('../models/Refund');
const { sendRefunds } = require('../services/payments');

// Stands in for Razorpay, so nothing leaves this computer.
const bank = { orders: {}, payments: {}, refunds: {}, down: false };
const server = http.createServer(async (req, res) => {
  let text = '';
  for await (const part of req) text += part;
  const body = text && JSON.parse(text);
  const [, kind, id, what] = req.url.split('/');
  const answer = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  if (bank.down) return answer({}, 500);
  if (kind === 'orders') { const order = { id: `order_${Object.keys(bank.orders).length + 1}`, ...body }; bank.orders[order.id] = order; return answer(order); }
  if (what === 'refunds') return answer({ items: bank.refunds[id] || [] });
  if (what === 'refund') { (bank.refunds[id] ||= []).push(body); return answer(body); }
  return answer(bank.payments[id] || {}, bank.payments[id] ? 200 : 404);
});
const sign = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');

before(async () => {
  await start();
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  Object.assign(env, { razorpayUrl: `http://127.0.0.1:${server.address().port}`, razorpayId: 'rzp_test_1', razorpaySecret: 'secret', razorpayHook: 'hook' });
});
after(async () => { server.close(); await stop(); });
beforeEach(() => { bank.down = false; });

const open = async (buyer, item, extra) => (await buyer.post('/api/pay', orderBody([{ product: String(item._id), qty: 1 }], extra))).body;
const settle = (opened, id, amount = opened.amount) => { bank.payments[id] = { id, order_id: opened.order, amount, status: 'captured', method: 'upi' }; };
const done = (buyer, opened, id, signature = sign(`${opened.order}|${id}`, 'secret')) => buyer.post('/api/pay/done', { order: opened.order, payment: id, signature });

test('an order is placed only after the bank has the whole amount', async () => {
  const [buyer, other, item] = [await person(), await person(), await product('Shopping')];
  const opened = await open(buyer, item);
  assert.equal(opened.key, 'rzp_test_1');
  assert.equal(await Order.countDocuments({ user: buyer.id }), 0);
  settle(opened, 'pay_short', 100);
  assert.equal((await done(buyer, opened, 'pay_short')).status, 409, 'too little');
  settle(opened, 'pay_good1');
  assert.equal((await done(buyer, opened, 'pay_good1', 'made up')).status, 400);
  assert.equal((await done(other, opened, 'pay_good1')).status, 400, 'not theirs');
  // A new price does not change what was paid for.
  await Product.updateOne({ _id: item._id }, { $inc: { price: 100 } });
  const [first, again] = await Promise.all([done(buyer, opened, 'pay_good1'), done(buyer, opened, 'pay_good1')]);
  assert.deepEqual([first.status, again.status, first.body._id], [200, 200, again.body._id]);
  assert.deepEqual([first.body.isPaid, first.body.paymentMethod, first.body.payment.method, first.body.totalPrice * 100], [true, 'Online', 'upi', opened.amount]);
});

test('the bank can finish an order for a browser that closed, and a sold-out one is paid back', async () => {
  const [buyer, item] = [await person(), await product('Shopping', { category: 'Electronics' })];
  const hook = (id, order, secret = 'hook') => { const text = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id, order_id: order } } } }); return request(app).post('/api/pay/hook').set('content-type', 'application/json').set('x-razorpay-signature', sign(text, secret)).send(text); };
  const opened = await open(buyer, item);
  settle(opened, 'pay_hook1');
  assert.equal((await hook('pay_hook1', opened.order, 'wrong')).status, 400);
  assert.equal((await hook('pay_hook1', opened.order)).status, 204);
  assert.equal(await Order.countDocuments({ user: buyer.id, isPaid: true }), 1);
  const late = await open(buyer, item);
  settle(late, 'pay_late1');
  await Product.updateOne({ _id: item._id }, { $set: { stock: 0 } });
  const refused = await done(buyer, late, 'pay_late1');
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /on its way back/);
  assert.equal(bank.refunds.pay_late1[0].amount, late.amount);
  assert.equal(await Order.countDocuments({ user: buyer.id }), 1);
});

test('cancelling pays back, even if the bank is down at that moment, and only once', async () => {
  const [buyer, item] = [await person(), await product('Grocery')];
  const opened = await open(buyer, item);
  settle(opened, 'pay_cancel1');
  const { body: order } = await done(buyer, opened, 'pay_cancel1');
  bank.down = true;
  const cancelled = await buyer.post(`/api/orders/${order._id}/cancel`);
  assert.deepEqual([cancelled.status, cancelled.body.status], [200, 'Cancelled']);
  assert.equal(bank.refunds.pay_cancel1, undefined);
  bank.down = false;
  await sendRefunds();
  await Refund.updateMany({}, { $set: { sentAt: null } }); // As if the answer had been lost.
  await sendRefunds();
  assert.deepEqual(bank.refunds.pay_cancel1.map((row) => row.amount), [opened.amount]);
  assert.equal((await Order.findById(order._id)).refunded, order.totalPrice);
});

test('paying twice for one checkout sends the second payment back', async () => {
  const [buyer, item] = [await person(), await product('Grocery')];
  const body = orderBody([{ product: String(item._id), qty: 1 }]);
  const [one, two] = [(await buyer.post('/api/pay', body)).body, (await buyer.post('/api/pay', body)).body];
  settle(one, 'pay_twice1');
  settle(two, 'pay_twice2');
  assert.equal((await done(buyer, one, 'pay_twice1')).status, 200);
  assert.equal((await done(buyer, two, 'pay_twice2')).status, 409);
  assert.deepEqual([bank.refunds.pay_twice1, bank.refunds.pay_twice2[0].amount], [undefined, two.amount]);
  assert.equal(await Order.countDocuments({ user: buyer.id }), 1);
});

test('without keys only cash is offered', async () => {
  const buyer = await person();
  env.razorpayId = '';
  assert.equal((await request(app).get('/api/health')).body.payments, false);
  assert.equal((await buyer.post('/api/pay', orderBody([{ product: String((await product('Shopping'))._id), qty: 1 }]))).status, 503);
  env.razorpayId = 'rzp_test_1';
});
