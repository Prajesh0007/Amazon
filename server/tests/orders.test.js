const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, orderBody } = require('./helpers');
const Product = require('../models/Product');
const Order = require('../models/Order');

before(start);
after(stop);

const line = (p, qty = 1) => ({ product: String(p._id), qty });
const stockOf = async (p) => (await Product.findById(p._id)).stock;

test('totals come from the database, not from the browser', async () => {
  const user = await person();
  const item = await product('Shopping');
  const res = await user.post('/api/orders', orderBody([{ ...line(item, 2), price: 1 }], { totalPrice: 1, itemsPrice: 1, isPaid: true, status: 'Delivered' }));
  assert.equal(res.status, 201);
  const items = item.price * 2;
  assert.equal(res.body.itemsPrice, items);
  assert.equal(res.body.taxPrice, res.body.orderItems.reduce((sum, row) => sum + row.tax, 0));
  assert.equal(res.body.shippingPrice, items >= 1000 ? 0 : 150);
  assert.equal(res.body.totalPrice, items + res.body.taxPrice + res.body.shippingPrice);
  assert.equal(res.body.isPaid, false);
  assert.equal(res.body.status, 'Placed');
});

test('an order takes stock, and cancelling puts it back once', async () => {
  const user = await person();
  const item = await product('Grocery');
  const before_ = await stockOf(item);
  const { body } = await user.post('/api/orders', orderBody([line(item, 3)]));
  assert.equal(await stockOf(item), before_ - 3);
  assert.equal((await user.post(`/api/orders/${body._id}/cancel`)).status, 200);
  assert.equal((await user.post(`/api/orders/${body._id}/cancel`)).status, 409);
  assert.equal(await stockOf(item), before_);
});

test('ten people racing for three items: exactly three get one', async () => {
  const item = await product('Shopping', { category: 'Fashion' });
  await Product.updateOne({ _id: item._id }, { stock: 3 });
  const people = await Promise.all(Array.from({ length: 10 }, () => person()));
  const results = await Promise.all(people.map((p) => p.post('/api/orders', orderBody([line(item)]))));
  assert.equal(results.filter((r) => r.status === 201).length, 3);
  assert.equal(results.filter((r) => r.status === 409).length, 7);
  assert.equal(await stockOf(item), 0);
});

test('if one item is sold out, nothing else is taken', async () => {
  const user = await person();
  const [a, b] = await Product.find({ serviceType: 'Food' }).limit(2).lean();
  await Product.updateOne({ _id: b._id }, { stock: 0 });
  const before_ = await stockOf(a);
  assert.equal((await user.post('/api/orders', orderBody([line(a), line(b)]))).status, 409);
  assert.equal(await stockOf(a), before_);
});

test('a double click places one order', async () => {
  const user = await person();
  const item = await product('Pharmacy');
  const before_ = await stockOf(item);
  const body = orderBody([line(item)]);
  const [a, b] = await Promise.all([user.post('/api/orders', body), user.post('/api/orders', body)]);
  assert.equal(a.body._id, b.body._id);
  assert.equal(await Order.countDocuments({ user: user.id }), 1);
  assert.equal(await stockOf(item), before_ - 1);
});

test('bad quantities, addresses and booking-only services are refused', async () => {
  const user = await person();
  const item = await product('Shopping');
  const stay = await product('Stay');
  const cases = [
    orderBody([]),
    orderBody([line(item, 0)]),
    orderBody([line(item, -5)]),
    orderBody([line(item, 1.5)]),
    orderBody([line(item, 9999)]),
    orderBody([line(stay)]),
    orderBody([line(item)], { tip: -100 }),
    orderBody([line(item)], { shippingAddress: { address: 'x', city: 'y', postalCode: 'abc' } }),
    orderBody([line(item)], { paymentMethod: 'Free' }),
  ];
  for (const [index, body] of cases.entries()) assert.equal((await user.post('/api/orders', body)).status, 400, `case ${index}`);
});

test('people see their own orders and nobody else\'s', async () => {
  const [owner, stranger, admin] = [await person(), await person(), await person('admin')];
  const item = await product('Shopping');
  const { body } = await owner.post('/api/orders', orderBody([line(item)]));
  assert.equal((await owner.get('/api/orders/myorders')).body.length, 1);
  assert.equal((await owner.get(`/api/orders/${body._id}`)).status, 200);
  assert.equal((await stranger.get(`/api/orders/${body._id}`)).status, 404);
  assert.equal((await stranger.post(`/api/orders/${body._id}/cancel`)).status, 404);
  assert.equal((await admin.get(`/api/orders/${body._id}`)).status, 200);
  assert.equal((await stranger.get('/api/orders')).status, 403);
  assert.equal((await request(app).get(`/api/orders/${body._id}`)).status, 401);
});

test('an order moves forward one step at a time', async () => {
  const [user, admin] = [await person(), await person('admin')];
  const item = await product('Shopping');
  const { body } = await user.post('/api/orders', orderBody([line(item)]));
  const set = (status) => admin.patch(`/api/orders/${body._id}/status`, { status });
  assert.equal((await user.patch(`/api/orders/${body._id}/status`, { status: 'Delivered' })).status, 404);
  assert.equal((await set('Delivered')).status, 409);
  assert.equal((await set('Packed')).status, 200);
  assert.equal((await set('Out for delivery')).status, 200);
  assert.equal((await user.post(`/api/orders/${body._id}/cancel`)).status, 409);
  const done = await set('Delivered');
  assert.equal(done.body.isPaid, true);
  assert.equal(done.body.statusHistory.length, 4);
});

test('one review per person, and only from people who received it', async () => {
  const [buyer, visitor, admin] = [await person(), await person(), await person('admin')];
  const item = await product('Shopping', { category: 'Computing' });
  const url = `/api/products/${item._id}/reviews`;
  const receive = async (who) => {
    const { body } = await who.post('/api/orders', orderBody([line(item)]));
    for (const status of ['Packed', 'Out for delivery', 'Delivered']) await admin.patch(`/api/orders/${body._id}/status`, { status });
  };
  await receive(buyer);

  assert.equal((await buyer.post(url, { rating: 5, comment: 'Works very well.', isVerified: false })).status, 201);
  assert.equal((await visitor.post(url, { rating: 2, comment: 'Never tried it.', isVerified: true })).status, 403);
  await receive(visitor);
  assert.equal((await visitor.post(url, { rating: 2, comment: 'Not for me.' })).status, 201);
  assert.equal((await visitor.post(url, { rating: 3, comment: 'Changed my mind.' })).status, 201);
  assert.equal((await visitor.post(url, { rating: 9, comment: 'Out of range' })).status, 400);

  const res = await request(app).get(url);
  assert.equal(res.body.total, 2);
  assert.deepEqual(res.body.breakdown, { 5: 1, 4: 0, 3: 1, 2: 0, 1: 0 });
  assert.equal(JSON.stringify(res.body).includes(buyer.id), false, 'user ids are not exposed');
  assert.equal((await Product.findById(item._id)).rating, 4);
});

test('the cart keeps what is sold and forgets what is not', async () => {
  const user = await person();
  const item = await product('Grocery');
  const res = await user.post('/api/cart', { items: [line(item, 2), { product: 'e'.repeat(24), qty: 1 }] });
  assert.equal(res.body.items.length, 1);
  assert.equal(res.body.items[0].product.name, item.name);
  assert.equal((await user.post('/api/cart', { items: [{ product: { $ne: null }, qty: 1 }] })).status, 400);
});

test('an order is refused when its price is not the one that was shown', async () => {
  const user = await person();
  const item = await product('Shopping');
  const { body: quote } = await user.post('/api/orders/quote', { items: [line(item)] });
  const before_ = await stockOf(item);
  await Product.updateOne({ _id: item._id }, { price: item.price + 100 });
  assert.equal((await user.post('/api/orders', orderBody([line(item)], { expectedTotal: quote.totalPrice }))).status, 409);
  assert.equal(await stockOf(item), before_);
  await Product.updateOne({ _id: item._id }, { price: item.price });
  assert.equal((await user.post('/api/orders', orderBody([line(item)], { expectedTotal: quote.totalPrice }))).status, 201);
});

test('repeating a checkout with different items is not passed off as the first order', async () => {
  const user = await person();
  const item = await product('Shopping');
  const body = orderBody([line(item)]);
  const first = await user.post('/api/orders', body);
  assert.equal((await user.post('/api/orders', body)).body._id, first.body._id);
  assert.equal((await user.post('/api/orders', { ...body, items: [line(item, 2)] })).status, 409);
  assert.equal(await Order.countDocuments({ user: user.id }), 1);
});

test('things bought before are shown as they are sold today', async () => {
  const user = await person();
  const dish = await product('Food', { isVeg: true });
  await user.post('/api/orders', orderBody([line(dish)]));
  const { body } = await user.get('/api/orders/bought');
  assert.equal(body.length, 1);
  assert.equal(body[0].isVeg, true);
  assert.equal(body[0].price, dish.price);
});
