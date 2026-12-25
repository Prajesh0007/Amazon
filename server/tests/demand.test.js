const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, orderBody } = require('./helpers');
const demand = require('../services/demand');
const Order = require('../models/Order');
const Setting = require('../models/Setting');

const at = (day, hour) => Date.parse(`2026-12-${day}T${String(hour).padStart(2, '0')}:30:00+05:30`); // The 23rd is a Wednesday, the 26th a Saturday.

before(start);
after(stop);

test('food, rides and groceries follow the clock, everything else stands still', () => {
  Object.assign(demand.state, { on: true, busy: {}, popular: new Set(['7']) });
  const percent = (serviceType, when, _id = '1') => demand.rush({ _id, serviceType }, when)?.percent ?? 0;
  assert.deepEqual([percent('Food', at(23, 20)), percent('Food', at(23, 16)), percent('Food', at(23, 22))], [10, 0, 0]);
  assert.deepEqual([percent('Ride', at(23, 9)), percent('Ride', at(26, 9)), percent('Ride', at(23, 2))], [20, 10, 15]);
  assert.deepEqual([percent('Grocery', at(23, 11)), percent('Grocery', at(23, 19))], [-5, 5]);
  assert.equal(percent('Food', at(23, 20), '7'), 14, 'ordered often');
  for (const still of ['Shopping', 'Pharmacy', 'HomeService', 'Stay']) assert.equal(percent(still, at(23, 20), '7'), 0, still);
  demand.state.busy = { Ride: 0.5, Food: 0.5 };
  assert.deepEqual([percent('Ride', at(23, 18)), percent('Food', at(23, 20))], [50, 25], 'never more than the limit');
  demand.state.on = false;
});

test('the price on the page is the price of the order, and waiting orders raise it', async () => {
  const dish = await product('Food');
  const buyer = await person();
  Object.assign(demand.state, { on: true, window: 0 });
  await Setting.deleteOne({ _id: 'demand' });
  await Order.collection.insertMany(Array.from({ length: 5 }, (_, i) => ({ user: dish._id, idempotencyKey: `d${i}`, status: 'Placed', orderItems: [{ product: dish._id, serviceType: 'Food', qty: 3, price: 1 }], createdAt: new Date() })));
  await demand.refresh();
  assert.equal(demand.state.busy.Food, 0.15);
  const shown = (await request(app).get(`/api/products/${dish._id}`)).body;
  assert.ok(shown.price > dish.price && shown.usual === dish.price && shown.rush.why.includes('Ordered often'));
  const placed = await buyer.post('/api/orders', orderBody([{ product: String(dish._id), qty: 1 }]));
  assert.equal(placed.status, 201, placed.text);
  assert.equal(placed.body.orderItems[0].price, shown.price);
  demand.state.on = false;
});
