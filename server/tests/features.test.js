const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody } = require('./helpers');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Booking = require('../models/Booking');
const Refill = require('../models/Refill');

before(start);
after(stop);

test('a cancelled order that fails half way stays as it was, and sales skip jobs nobody took', async () => {
  const [user, admin] = [await person('user', { points: 40 }), await person('admin')];
  const PointsEntry = require('../models/PointsEntry');
  const Product = require('../models/Product');
  const milk = await product('Grocery');
  const { body: order } = await user.post('/api/orders', orderBody([{ product: String(milk._id), qty: 2 }], { usePoints: true }));
  const real = PointsEntry.create;
  PointsEntry.create = async () => { throw new Error('the server stopped here'); };
  assert.equal((await user.post(`/api/orders/${order._id}/cancel`)).status, 500);
  PointsEntry.create = real;
  assert.equal((await user.get(`/api/orders/${order._id}`)).body.status, 'Placed');
  assert.equal((await Product.findById(milk._id).lean()).stock, milk.stock - 2);
  assert.equal((await user.post(`/api/orders/${order._id}/cancel`)).status, 200);
  assert.equal((await Product.findById(milk._id).lean()).stock, milk.stock);

  const before = (await admin.get('/api/admin/stats')).body;
  await Booking.create({ user: user.id, service: milk._id, serviceName: 'Tap repair', bookingType: 'HomeService', status: 'Pending', totalPrice: 249 });
  assert.equal((await admin.get('/api/admin/stats')).body.revenue, before.revenue);
});

const line = (p, qty = 1, choice) => ({ product: String(p._id), qty, choice });
const news = async (who) => (await who.get('/api/notices')).body;
const deliver = async (admin, id) => {
  for (const status of ['Packed', 'Out for delivery', 'Delivered']) assert.equal((await admin.patch(`/api/orders/${id}/status`, { status })).status, 200);
};

test('a size and colour have to be real, and each is its own line', async () => {
  const user = await person();
  const shirt = await product('Shopping', { name: 'Heavyweight cotton T-shirt', choices: { $ne: null } });
  for (const choice of [undefined, 'M', 'M, Purple', 'Navy, M']) assert.equal((await user.post('/api/orders', orderBody([line(shirt, 1, choice)]))).status, 409, String(choice));
  const { status, body } = await user.post('/api/orders', orderBody([line(shirt, 1, 'M, Navy'), line(shirt, 2, 'L, White')]));
  assert.equal(status, 201);
  assert.deepEqual(body.orderItems.map(({ choice, qty }) => [choice, qty]), [['M, Navy', 1], ['L, White', 2]]);
  assert.equal((await Product.findById(shirt._id)).stock, shirt.stock - 3);
  await Product.updateOne({ _id: shirt._id }, { stock: 2 });
  assert.equal((await user.post('/api/orders/quote', { items: [line(shirt, 1, 'S, Sand'), line(shirt, 2, 'M, Sand')] })).status, 409, 'choices share the stock');
  await user.post('/api/cart', { items: [line(shirt, 1, 'S, Sand'), line(shirt, 1, 'M, Sand')] });
  assert.equal((await user.get('/api/cart')).body.items.length, 2);
});

test('an offer takes off the right amount, once per person, and cancelling gives it back', async () => {
  const [user, admin] = [await person(), await person('admin')];
  assert.equal((await admin.post('/api/admin/offers', { code: 'hal', text: '50% off food', percent: 50, maxOff: 100, minSpend: 100, serviceType: 'Food' })).status, 400, 'short codes are refused');
  assert.equal((await user.post('/api/admin/offers', { code: 'HALFOFF', text: '50% off food', percent: 50, maxOff: 100 })).status, 403);
  assert.equal((await admin.post('/api/admin/offers', { code: 'halfoff', text: '50% off food', percent: 50, maxOff: 100, minSpend: 100, serviceType: 'Food' })).status, 201);
  const [dish, milk] = [await product('Food', { price: { $gte: 300 } }), await product('Grocery')];

  assert.ok((await user.post('/api/orders/quote', { items: [line(milk)], code: 'HALFOFF' })).body.offerProblem, 'groceries do not count');
  const items = [line(dish), line(milk)];
  const quote = (await user.post('/api/orders/quote', { items, code: 'halfoff' })).body;
  assert.equal(quote.discount, 100);
  assert.equal(quote.taxPrice, Math.round((dish.price + milk.price - 100) * 0.18));

  const [a, b] = await Promise.all([1, 2].map(() => user.post('/api/orders', orderBody(items, { code: 'HALFOFF' }))));
  assert.deepEqual([a.status, b.status].sort(), [201, 409], 'two at once: one gets it');
  const order = a.status === 201 ? a.body : b.body;
  assert.equal(order.totalPrice, quote.totalPrice);
  assert.equal((await user.post('/api/orders', orderBody(items, { code: 'HALFOFF' }))).status, 409);
  await user.post(`/api/orders/${order._id}/cancel`);
  assert.equal((await user.post('/api/orders', orderBody(items, { code: 'HALFOFF' }))).status, 201);

  const twice = await person();
  const body = orderBody(items, { code: 'HALFOFF' });
  const sent = await Promise.all([1, 2, 3].map(() => twice.post('/api/orders', body)));
  assert.ok(sent.every((r) => r.body._id === sent[0].body._id && r.body._id), 'the same order sent three times is one order');
  assert.equal(await Order.countDocuments({ user: twice.id }), 1);

  const { _id } = (await admin.get('/api/admin/offers')).body.find((offer) => offer.code === 'HALFOFF');
  await admin.patch(`/api/admin/offers/${_id}`, { active: false });
  assert.ok(!(await request(app).get('/api/offers')).body.some((offer) => offer.code === 'HALFOFF'));
});

test('a delivery time has to be on the list, and fills up', async () => {
  const user = await person();
  const milk = await product('Grocery');
  const slots = (await request(app).get('/api/orders/slots')).body;
  assert.ok(slots.length >= 12);
  const { start: slot, left } = slots.at(-1);
  assert.equal((await user.post('/api/orders', orderBody([line(milk)], { slot: new Date(Date.parse(slot) + 60_000).toISOString() }))).status, 409);
  const placed = await user.post('/api/orders', orderBody([line(milk)], { slot, note: 'Ring twice' }));
  assert.equal(placed.body.slot, slot);
  assert.equal(placed.body.note, 'Ring twice');
  assert.equal((await request(app).get('/api/orders/slots')).body.at(-1).left, left - 1);
  await Order.insertMany(Array.from({ length: left - 1 }, () => ({ ...placed.body, _id: undefined, user: user.id, idempotencyKey: crypto.randomUUID() })));
  assert.equal((await user.post('/api/orders', orderBody([line(milk)], { slot }))).status, 409);
});

test('shopping can be returned once within a week, food cannot', async () => {
  const [user, stranger, admin] = [await person(), await person(), await person('admin')];
  const [ball, dish] = [await product('Shopping', { name: 'Leather cricket ball' }), await product('Food')];
  const { body: order } = await user.post('/api/orders', orderBody([line(ball)]));
  const { body: meal } = await user.post('/api/orders', orderBody([line(dish)]));
  const ask = (who, id) => who.post(`/api/orders/${id}/return`, { reason: 'The seam has split.' });
  assert.equal((await ask(user, order._id)).status, 409, 'not delivered yet');
  await deliver(admin, order._id);
  await deliver(admin, meal._id);
  assert.equal((await ask(user, meal._id)).status, 409);
  assert.equal((await ask(stranger, order._id)).status, 409);
  assert.equal((await ask(user, order._id)).status, 200);
  assert.equal((await ask(user, order._id)).status, 409, 'only once');
  assert.equal((await user.patch(`/api/orders/${order._id}/return`, { accept: true })).status, 404, 'nobody accepts their own return');
  const stock = (await Product.findById(ball._id)).stock;
  const done = await admin.patch(`/api/orders/${order._id}/return`, { accept: true });
  assert.equal(done.body.status, 'Returned');
  assert.equal(done.body.isPaid, false);
  assert.equal((await Product.findById(ball._id)).stock, stock + 1);
  assert.equal((await admin.patch(`/api/orders/${order._id}/return`, { accept: true })).status, 409);
  const late = await user.post('/api/orders', orderBody([line(ball)]));
  await deliver(admin, late.body._id);
  await Order.updateOne({ _id: late.body._id }, { deliveredAt: new Date(Date.now() - 8 * 86_400_000) });
  assert.equal((await ask(user, late.body._id)).status, 409);
});

test('people hear about their orders, privately', async () => {
  const [user, stranger, admin] = [await person(), await person(), await person('admin')];
  const { body } = await user.post('/api/orders', orderBody([line(await product('Grocery'))]));
  await admin.patch(`/api/orders/${body._id}/status`, { status: 'Packed' });
  const { notices, unread } = await news(user);
  assert.equal(unread, 1);
  assert.match(notices[0].text, /is packed/);
  assert.equal((await news(stranger)).unread, 0);
  await user.post('/api/notices/read');
  assert.equal((await news(user)).unread, 0);
  assert.equal((await request(app).get('/api/notices')).status, 401);
});

test('those who asked are told once when an item is back', async () => {
  const [seller, buyer] = [await person('seller'), await person()];
  const { body: mug } = await seller.post('/api/seller/products', { name: 'Blue mug', description: 'A stoneware mug, glazed in blue.', price: 450, category: 'Home', images: ['https://images.example.com/mug.jpg'], stock: 0 });
  await approveListings();
  assert.equal((await buyer.post(`/api/products/${mug._id}/waiting`)).status, 204);
  assert.equal(JSON.stringify((await request(app).get(`/api/products/${mug._id}`)).body).includes(buyer.id), false, 'who is waiting stays private');
  await seller.put(`/api/seller/products/${mug._id}`, { stock: 4 });
  await seller.put(`/api/seller/products/${mug._id}`, { stock: 5 });
  assert.equal((await news(buyer)).notices.filter((n) => /back in stock/.test(n.text)).length, 1);
  assert.equal((await buyer.post(`/api/products/${mug._id}/waiting`)).status, 409);
});

const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

test('stays that are full on your dates are left out, and the calendar says when', async () => {
  const user = await person();
  const stay = await product('Stay', { category: 'Suites' });
  await Product.updateOne({ _id: stay._id }, { stock: 1 });
  await user.post('/api/bookings/stay', { service: String(stay._id), checkIn: day(40), checkOut: day(42), guests: 1 });
  const found = async (from, to) => (await request(app).get(`/api/products?serviceType=Stay&limit=48&from=${from}&to=${to}`)).body.products.some((p) => p._id === String(stay._id));
  assert.equal(await found(day(41), day(44)), false);
  assert.equal(await found(day(42), day(44)), true, 'the check-out day is free');
  assert.deepEqual((await request(app).get(`/api/bookings/stay-nights/${stay._id}`)).body, [day(40), day(41)]);
});

test('a ride for later does not block a ride now', async () => {
  const [rider, captain] = [await person(), await person('captain')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const ride = { service: String((await product('Ride'))._id), pickup: { address: 'Bandra station', lat: 19.0544, lng: 72.8406 }, drop: { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 } };
  const at = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
  assert.equal((await rider.post('/api/bookings/ride', { ...ride, scheduledFor: at(0.1) })).status, 400);
  assert.equal((await rider.post('/api/bookings/ride', { ...ride, scheduledFor: at(24 * 9) })).status, 400);
  const later = await rider.post('/api/bookings/ride', { ...ride, scheduledFor: at(20) });
  const now = await rider.post('/api/bookings/ride', ride);
  assert.deepEqual([later.status, now.status], [201, 201]);
  for (const { body } of [later, now]) assert.equal((await captain.post(`/api/captain/jobs/${body._id}/accept`)).status, 200);
});

test('a finished ride is rated once, and the captain keeps the average', async () => {
  const [rider, captain] = [await person(), await person('captain')];
  const make = () => Booking.create({ user: rider.id, captain: captain.id, service: rider.id, serviceName: 'Auto', bookingType: 'Ride', status: 'Completed', totalPrice: 100, completedAt: new Date() });
  const [a, b] = [await make(), await make()];
  const rate = (who, id, stars) => who.post(`/api/bookings/${id}/rating`, { stars });
  assert.equal((await rate(rider, a._id, 6)).status, 400);
  assert.equal((await rate(captain, a._id, 5)).status, 409, 'not their own ride');
  assert.equal((await rate(rider, a._id, 5)).status, 200);
  assert.equal((await rate(rider, a._id, 1)).status, 409);
  await rate(rider, b._id, 4);
  const summary = (await captain.get('/api/captain/summary')).body;
  assert.deepEqual([summary.rating, summary.numRatings], [4.5, 2]);
  assert.equal(summary.daily.length, 7);
  assert.equal(summary.daily.at(-1).earned, 160);
});

test('moving a visit offers it to captains again', async () => {
  const [user, captain] = [await person(), await person('captain')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const noon = (n) => `${day(n)}T06:30:00Z`;
  const { body } = await user.post('/api/bookings/home-service', { service: String((await product('HomeService'))._id), scheduledFor: noon(2), address: '4 Carter Road, Bandra', problem: 'The tap drips all night.' });
  const accepted = await captain.post(`/api/captain/jobs/${body._id}/accept`);
  assert.equal(accepted.body.problem, 'The tap drips all night.');
  assert.equal((await user.patch(`/api/bookings/${body._id}/time`, { scheduledFor: `${day(2)}T20:30:00Z` })).status, 400);
  const moved = await user.patch(`/api/bookings/${body._id}/time`, { scheduledFor: noon(3) });
  assert.equal(moved.body.status, 'Pending');
  assert.equal(moved.body.captain, undefined);
  assert.match((await news(captain)).notices[0].text, /moved to another time/);
});

test('refill reminders are for health items and move on when you order', async () => {
  const user = await person();
  const [vitamin, dish] = [await product('Pharmacy'), await product('Food')];
  assert.equal((await user.put(`/api/refills/${dish._id}`, { everyDays: 30 })).status, 404);
  assert.equal((await user.put(`/api/refills/${vitamin._id}`, { everyDays: 7 })).status, 400);
  assert.equal((await user.put(`/api/refills/${vitamin._id}`, { everyDays: 30 })).status, 200);
  await Refill.updateOne({ user: user.id }, { nextOn: new Date(Date.now() - 86_400_000) });
  await user.post('/api/orders', orderBody([line(vitamin)]));
  const [refill] = (await user.get('/api/refills')).body;
  assert.ok(Math.abs(Date.parse(refill.nextOn) - Date.now() - 30 * 86_400_000) < 60_000);
  await user.put(`/api/refills/${vitamin._id}`, { everyDays: 0 });
  assert.equal((await user.get('/api/refills')).body.length, 0);
});

test('someone can see where they are signed in and end one of those', async () => {
  const user = await person();
  const { PASSWORD } = require('./helpers');
  const phone = await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.9.9').set('User-Agent', 'Phone').send({ email: user.email, password: PASSWORD });
  const cookie = phone.headers['set-cookie'][0].split(';')[0];
  const { body } = await user.get('/api/auth/sessions').set('Cookie', user.cookie);
  assert.equal(body.length, 2);
  assert.equal(body.filter((s) => s.here).length, 1);
  const other = body.find((s) => s.userAgent === 'Phone');
  const stranger = await person();
  await stranger.del(`/api/auth/sessions/${other.id}`);
  assert.equal((await user.get('/api/auth/sessions')).body.length, 2, 'a stranger cannot end it');
  assert.equal((await user.del(`/api/auth/sessions/${other.id}`)).status, 204);
  assert.equal((await request(app).post('/api/auth/refresh').set('X-App', 'web').set('Cookie', cookie)).body.user, null);
});

test('the address book holds five, and saved items remember their price', async () => {
  const user = await person();
  const address = { label: 'Work', address: '1 Dalal Street', city: 'Mumbai', postalCode: '400001' };
  for (let i = 0; i < 5; i += 1) assert.equal((await user.post('/api/auth/addresses', address)).status, 201);
  assert.equal((await user.post('/api/auth/addresses', address)).status, 409);
  const { addresses } = (await user.get('/api/auth/me')).body.user;
  assert.equal((await user.del(`/api/auth/addresses/${addresses[0]._id}`)).body.user.addresses.length, 4);

  const item = await product('Shopping', { category: 'Computing' });
  const items = [{ product: String(item._id), list: 'General' }];
  await user.put('/api/auth/wishlist', { items });
  await Product.updateOne({ _id: item._id }, { price: item.price - 100 });
  await user.put('/api/auth/wishlist', { items });
  const [saved] = (await user.get('/api/auth/wishlist')).body.items;
  assert.equal(saved.price - saved.product.price, 100);
});

test('a seller sees open questions about their own items, and the asker hears back', async () => {
  const [seller, other, buyer] = [await person('seller'), await person('seller'), await person()];
  const { body: mug } = await seller.post('/api/seller/products', { name: 'Green mug', description: 'A stoneware mug, glazed in green.', price: 450, category: 'Home', images: ['https://images.example.com/mug.jpg'], stock: 3 });
  await approveListings();
  const { body: question } = await buyer.post(`/api/products/${mug._id}/questions`, { question: 'Is it dishwasher safe?' });
  assert.equal((await seller.get('/api/seller/questions')).body[0].product.name, 'Green mug');
  assert.equal((await other.get('/api/seller/questions')).body.length, 0);
  const answered = await seller.put(`/api/products/${mug._id}/questions/${question._id}`, { answer: 'Yes, on the top shelf.' });
  assert.equal(answered.body.user, undefined, 'who asked stays private');
  assert.equal((await seller.get('/api/seller/questions')).body.length, 0);
  assert.match((await news(buyer)).notices[0].text, /has an answer/);
});

test('the quick filter shows dishes that cook in 15 minutes', async () => {
  const { body } = await request(app).get('/api/products?serviceType=Food&quick=1');
  assert.ok(body.total > 0 && body.products.every((p) => p.cookingTime <= 15));
});
