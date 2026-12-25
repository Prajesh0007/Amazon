const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody, ADDRESS } = require('./helpers');
const env = require('../config/env');
const Booking = require('../models/Booking');
const Business = require('../models/Business');
const Order = require('../models/Order');
const Product = require('../models/Product');
const RepeatOrder = require('../models/RepeatOrder');
const { mondayOf } = require('../services/payouts');

before(start);
after(stop);

const line = (id, qty = 1, choice) => ({ product: String(id), qty, choice });
const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const SHIRT = { name: 'Block-print shirt', description: 'Soft cotton, printed by hand.', price: 900, category: 'Fashion', images: ['https://images.example.com/a.jpg'], stock: 1, choices: [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'Sand'] }] };
const deliver = async (admin, id) => { for (const status of ['Packed', 'Out for delivery', 'Delivered']) await admin.patch(`/api/orders/${id}/status`, { status }); };

test('each size and colour has its own stock', async () => {
  const [seller, a, b] = [await person('seller'), await person(), await person()];
  const variants = [['S, Navy', 1], ['S, Sand', 0], ['M, Navy', 2], ['M, Sand', 4]].map(([choice, stock]) => ({ choice, stock }));
  assert.equal((await seller.post('/api/seller/products', { ...SHIRT, variants: variants.slice(1) })).status, 400, 'every combination is counted');
  assert.equal((await seller.post('/api/seller/products', { ...SHIRT, stock: undefined })).status, 400);
  const { body: shirt } = await seller.post('/api/seller/products', { ...SHIRT, stock: undefined, variants });
  await approveListings();
  assert.equal(shirt.stock, 7, 'the total is their sum');
  const order = (who, choice, qty = 1) => who.post('/api/orders', orderBody([line(shirt._id, qty, choice)]));
  assert.equal((await order(a, 'S, Sand')).status, 409);
  const last = await Promise.all([order(a, 'S, Navy'), order(b, 'S, Navy')]);
  assert.deepEqual(last.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await order(a, 'M, Navy', 3)).status, 409);
  const left = async () => { const p = await Product.findById(shirt._id).lean(); return [p.stock, p.variants.map((v) => v.stock)]; };
  assert.deepEqual(await left(), [6, [0, 0, 2, 4]]);
  const made = last.find((r) => r.status === 201).body;
  await (String(made.user) === a.id ? a : b).post(`/api/orders/${made._id}/cancel`);
  assert.deepEqual(await left(), [7, [1, 0, 2, 4]]);
  assert.equal((await seller.put(`/api/seller/products/${shirt._id}`, { stock: 50 })).status, 400);
  await seller.put(`/api/seller/products/${shirt._id}`, { choices: [{ name: 'Size', values: ['One size'] }], stock: 3, stockWas: 7 });
  assert.equal((await Product.findById(shirt._id).lean()).variants, undefined);
});

test('only people who received an item add their own photos to a review', async () => {
  const [buyer, other, admin] = [await person(), await person(), await person('admin')];
  const milk = String((await product('Grocery'))._id);
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
  const photo = async (who) => (await who.post('/api/photos').set('Content-Type', 'image/png').send(png)).body.url;
  const review = (who, photos) => who.post(`/api/products/${milk}/reviews`, { rating: 5, comment: 'Always fresh.', photos });
  const [mine, theirs] = [await photo(buyer), await photo(other)];
  assert.equal((await review(buyer, [mine])).status, 403);
  await deliver(admin, (await buyer.post('/api/orders', orderBody([line(milk)]))).body._id);
  assert.equal((await review(buyer, [theirs])).status, 400);
  assert.equal((await review(buyer, ['https://evil.example/a.jpg'])).status, 400);
  assert.equal((await review(buyer, [mine])).status, 201);
  assert.deepEqual((await request(app).get(`/api/products/${milk}/reviews`)).body.reviews[0].photos, [mine]);
});

test('pictures stop before the database is full, and orders carry on', async () => {
  const [seller, user] = [await person('seller'), await person()];
  const Photo = require('../models/Photo');
  const Prescription = require('../models/Prescription');
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
  const send = (who, url) => who.post(url).set('Content-Type', 'image/png').send(png);
  const { body } = await send(seller, '/api/photos');
  assert.equal((await Photo.findById(body.url.slice(-24)).lean()).bytes, png.length);
  const full = await Promise.all([[Photo, 'owner', 300], [Prescription, 'user', 100]].map(([Model, who, mb]) => Model.create({ [who]: seller.id, shop: true, image: png, bytes: mb * 1_000_000, type: 'image/png' })));
  assert.equal((await send(seller, '/api/photos')).status, 503);
  assert.equal((await send(user, '/api/prescriptions')).status, 503);
  assert.equal((await request(app).get(body.url)).status, 200, 'the ones already there still show');
  assert.equal((await user.post('/api/orders', orderBody([line((await product('Grocery'))._id)]))).status, 201);
  await Promise.all(full.map((doc) => doc.deleteOne()));
  assert.equal((await send(seller, '/api/photos')).status, 201);
});

test('a closed kitchen takes no orders, and food is never cooked for another day', async () => {
  const [user, admin] = [await person(), await person('admin')];
  const dish = await product('Food');
  const hour = new Date(Date.now() + 5.5 * 3_600_000).getUTCHours();
  const hours = (opens, closes) => admin.patch(`/api/admin/kitchens/${dish.business}`, { opens, closes });
  assert.equal((await user.patch(`/api/admin/kitchens/${dish.business}`, { opens: 1, closes: 2 })).status, 403);
  assert.equal((await hours(12, 9)).status, 400);
  await (hour === 0 ? hours(1, 24) : Business.updateOne({ _id: dish.business }, { hours: { opens: 0, closes: hour } }));
  const quote = (await user.post('/api/orders/quote', { items: [line(dish._id)] })).body;
  assert.match(quote.closed, /cooks from/);
  assert.equal((await user.post('/api/orders', orderBody([line(dish._id)]))).status, 409);
  assert.equal((await user.post('/api/orders', orderBody([line((await product('Grocery'))._id)]))).status, 201, 'other shops are not affected');
  await hours(8, 20);
  const slot = (await user.get('/api/orders/slots')).body.at(-1).start;
  assert.equal((await user.post('/api/orders', orderBody([line(dish._id)], { slot }))).status, 409);
  await Business.updateOne({ _id: dish.business }, { $unset: { hours: 1 } });
});

test('something like it is offered instead of a sold-out item', async () => {
  const fruit = await product('Grocery', { category: 'Fruits' });
  const { body } = await request(app).get(`/api/products/${fruit._id}/swaps`);
  assert.ok(body.length > 0 && body.length <= 3);
  for (const swap of body) assert.deepEqual([swap.category, swap.stock > 0, swap._id === String(fruit._id)], ['Fruits', true, false]);
});

test('friends fill one food order together, and each touches only their own dishes', async () => {
  const [host, friend] = [await person(), await person()];
  const [a, b, milk] = [await product('Food'), await product('Food', { _id: { $ne: (await product('Food'))._id } }), await product('Grocery')];
  const { code } = (await host.post('/api/groups')).body;
  const put = (who, items) => who.put(`/api/groups/${code}/items`, { items });
  assert.equal((await put(friend, [line(milk._id)])).status, 400);
  await Promise.all([put(host, [line(a._id)]), put(friend, [line(b._id, 2)])]);
  let seen = (await host.get(`/api/groups/${code}`)).body;
  assert.deepEqual(seen.items.map((i) => [i.mine, i.qty]).sort(), [[false, 2], [true, 1]].sort());
  await put(friend, []);
  assert.equal((await host.get(`/api/groups/${code}`)).body.items.length, 1);
  assert.equal((await friend.post(`/api/groups/${code}/close`)).status, 403);
  seen = (await host.post(`/api/groups/${code}/close`)).body;
  assert.equal(seen.open, false);
  assert.equal((await put(friend, [line(b._id)])).status, 409);
  assert.equal((await friend.get('/api/groups/0123456789ab')).status, 404);
});

test('weekly groceries are ordered once a week, and a problem is told', async () => {
  const [user, stranger] = [await person(), await person()];
  const [milk, dish, balm] = [await product('Grocery'), await product('Food'), await product('Pharmacy')];
  const { body: order } = await user.post('/api/orders', orderBody([line(milk._id, 2), line(balm._id)]));
  assert.equal((await stranger.post('/api/repeats', { order: order._id })).status, 409);
  const [repeat] = (await user.post('/api/repeats', { order: order._id })).body;
  assert.deepEqual([repeat.items.length, repeat.nextOn], [1, day(7)], 'only the groceries');
  await RepeatOrder.updateOne({ _id: repeat._id }, { nextOn: day(0) });
  env.cronSecret = 'only-for-this-test';
  await user.post('/api/cart', { items: [line(dish._id)] });
  const run = (secret) => request(app).get('/api/jobs/daily').set('Authorization', `Bearer ${secret}`);
  assert.equal((await run('guess')).status, 401);
  assert.equal((await run(env.cronSecret)).body.weeklyOrders, 1);
  await RepeatOrder.updateOne({ _id: repeat._id }, { nextOn: day(0) });
  assert.equal((await run(env.cronSecret)).body.weeklyOrders, 0, 'the same week is not ordered twice');
  assert.equal((await user.get('/api/cart')).body.items.length, 1, 'the cart is left alone');
  assert.equal(await Order.countDocuments({ user: user.id }), 2);
  assert.equal((await RepeatOrder.findById(repeat._id).lean()).nextOn, day(7));

  await RepeatOrder.updateOne({ _id: repeat._id }, { nextOn: day(-1) });
  await Product.updateOne({ _id: milk._id }, { stock: 0 });
  assert.equal((await run(env.cronSecret)).body.weeklyOrders, 0);
  assert.match((await user.get('/api/notices')).body.notices[0].text, /were not ordered.*sold out/);
  await Product.updateOne({ _id: milk._id }, { stock: milk.stock });
  env.cronSecret = '';
  assert.equal((await run('')).status, 401, 'without a secret the job is closed to everyone');
});

test('a host sets how late a stay can be cancelled, and keeps nights free', async () => {
  const [host, rival, guest] = [await person('seller'), await person('seller'), await person()];
  const { body: place } = await host.post('/api/seller/products', { name: 'Fig tree house', description: 'A quiet house with a garden.', price: 2000, category: 'Villas', serviceType: 'Stay', images: ['https://images.example.com/a.jpg'], stock: 2, place: 'Alibaug', maxGuests: 4, cancelDays: 7 });
  await approveListings();
  const book = (a, b) => guest.post('/api/bookings/stay', { service: place._id, checkIn: day(a), checkOut: day(b), guests: 2 });
  const [soon, far] = [(await book(3, 4)).body, (await book(20, 21)).body];
  const late = await guest.post(`/api/bookings/${soon._id}/cancel`);
  assert.equal(late.status, 409);
  assert.match(late.body.message, /time to cancel/);
  assert.equal((await guest.post(`/api/bookings/${far._id}/cancel`)).status, 200);

  const block = (who, blocked) => who.put(`/api/seller/products/${place._id}/blocked`, { from: day(10), to: day(12), blocked });
  assert.equal((await block(rival, true)).status, 404);
  assert.deepEqual((await block(host, true)).body.blocked, [day(10), day(11)]);
  assert.equal((await book(9, 11)).status, 409);
  assert.equal((await book(12, 13)).status, 201);
  assert.ok((await request(app).get(`/api/bookings/stay-nights/${place._id}`)).body.includes(day(10)));
  const found = async (a, b) => (await request(app).get(`/api/products?serviceType=Stay&from=${day(a)}&to=${day(b)}&limit=48`)).body.products.some((p) => p._id === place._id);
  assert.deepEqual([await found(10, 11), await found(12, 13)], [false, true]);
  await block(host, false);
  assert.equal((await book(10, 11)).status, 201);
});

test('captains close by see a ride before the others', async () => {
  const env = require('../config/env');
  const [near, far, a, b] = [await person('captain'), await person('captain'), await person(), await person()];
  for (const c of [near, far]) await c.put('/api/captain/duty', { onDuty: true });
  const trip = { service: String((await product('Ride'))._id), pickup: { address: 'Bandra station', lat: 19.0544, lng: 72.8406 }, drop: { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 } };
  const sees = async (who, id) => (await who.get('/api/captain/jobs')).body.open.find((job) => job._id === id);
  const plain = (await a.post('/api/bookings/ride', trip)).body;
  assert.ok(await sees(far, plain._id), 'nobody shares a place, so everyone sees it at once');

  env.ringSeconds = 60;
  await near.put('/api/captain/place', { place: { lat: 19.06, lng: 72.842 } });
  await far.put('/api/captain/place', { place: { lat: 19.2, lng: 72.97 } });
  const { body: ride } = await b.post('/api/bookings/ride', trip);
  assert.ok((await sees(near, ride._id)).awayKm < 2);
  assert.equal(await sees(far, ride._id), undefined);
  assert.equal((await far.post(`/api/captain/jobs/${ride._id}/accept`)).status, 409);
  await Booking.collection.updateOne({ _id: new Booking({ _id: ride._id })._id }, { $set: { createdAt: new Date(Date.now() - 10 * 60_000) } });
  assert.ok(await sees(far, ride._id));
  env.ringSeconds = 0;
});

test('a customer chooses who comes, by rating', async () => {
  const [good, better, user] = [await person('captain'), await person('captain'), await person()];
  const Captain = require('../models/Captain');
  await Captain.updateOne({ user: good.id }, { rating: 4.1, numRatings: 3, onDuty: true });
  await Captain.updateOne({ user: better.id }, { rating: 4.9, numRatings: 8, onDuty: true });
  const { body: workers } = await user.get('/api/bookings/workers?skill=Plumbing');
  const places = [better.id, good.id].map((id) => workers.findIndex((w) => w._id === id));
  assert.ok(places[0] > -1 && places[0] < places[1]);
  assert.deepEqual(Object.keys(workers[0]).sort(), ['_id', 'name', 'numRatings', 'rating']);
  const visit = { service: String((await product('HomeService'))._id), scheduledFor: `${day(2)}T06:30:00Z`, address: '4 Carter Road, Bandra' };
  assert.equal((await user.post('/api/bookings/home-service', { ...visit, worker: user.id })).status, 400);
  const { body } = await user.post('/api/bookings/home-service', { ...visit, worker: better.id });
  const sees = async (who) => (await who.get('/api/captain/jobs')).body.open.some((job) => job._id === body._id);
  assert.deepEqual([await sees(better), await sees(good)], [true, false]);
});

test('a finished week is settled once, with what it really came to', async () => {
  const [seller, captain, user, admin] = [await person('seller'), await person('captain'), await person(), await person('admin')];
  const { body: shirt } = await seller.post('/api/seller/products', { ...SHIRT, choices: undefined, stock: 9 });
  await approveListings();
  const orders = [];
  for (const qty of [2, 1]) { const { body } = await user.post('/api/orders', orderBody([line(shirt._id, qty)])); await deliver(admin, body._id); orders.push(body._id); }
  const week = mondayOf(2);
  const then = new Date(Date.parse(week) + 2 * 86_400_000);
  await Order.updateMany({ _id: { $in: orders } }, { deliveredAt: then });
  await Order.updateOne({ _id: orders[1] }, { status: 'Returned' });
  await Booking.create({ user: user.id, captain: captain.id, service: shirt._id, serviceName: 'Auto', bookingType: 'Ride', status: 'Completed', totalPrice: 500, completedAt: then });
  const { rows } = (await admin.get('/api/admin/payouts')).body;
  const of = (who) => rows.find((row) => row.person._id === who.id);
  assert.deepEqual([of(seller).amount, of(captain).amount, of(captain).collected], [1800, -100, 500], 'a return is not paid, and a captain owes a fifth of the cash');
  const settle = (who, kind, at = week) => admin.post('/api/admin/payouts', { person: who.id, kind, week: at });
  assert.equal((await seller.post('/api/admin/payouts', { person: seller.id, kind: 'seller', week })).status, 403);
  assert.equal((await settle(seller, 'seller', mondayOf(1))).status, 400, 'things can still come back');
  const both = await Promise.all([settle(seller, 'seller'), settle(seller, 'seller')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  assert.deepEqual((await seller.get('/api/seller/payouts')).body.filter((row) => row.week === week).map((row) => [row.amount, row.state]), [[1800, 'settled']]);
  assert.deepEqual((await captain.get('/api/captain/payouts')).body.filter((row) => row.week === week).map((row) => [row.amount, row.state]), [[-100, 'ready']]);
});
