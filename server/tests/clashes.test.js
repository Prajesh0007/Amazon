// Real life: several people, or one impatient person, doing things at the same moment.
const { test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { app, request, start, stop, person, product, approveListings, orderBody } = require('./helpers');
const Booking = require('../models/Booking');
const Order = require('../models/Order');
const Photo = require('../models/Photo');
const Product = require('../models/Product');
const StayNight = require('../models/StayNight');
const Table = require('../models/Table');
const TableHour = require('../models/TableHour');
const User = require('../models/User');

before(start);
after(stop);

const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const line = (id, qty = 1) => ({ product: String(id), qty });
const count = (answers, status) => answers.filter((answer) => answer.status === status).length;
const crowd = (n) => Promise.all(Array.from({ length: n }, () => person()));
const stockOf = async (id) => (await Product.findById(id).lean()).stock;
const BANDRA = { address: 'Bandra station', lat: 19.0544, lng: 72.8406 };
const AIRPORT = { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 };
const PLACE = { name: 'Fig tree house', description: 'A quiet house with a garden.', price: 2000, category: 'Villas', serviceType: 'Stay', images: ['https://images.example.com/a.jpg'], stock: 3, place: 'Alibaug', maxGuests: 2 };
const ownPlace = async (host, extra = {}) => {
  const { body } = await host.post('/api/seller/products', { ...PLACE, ...extra });
  await approveListings();
  return body;
};

test('one piece is left and twelve people press Buy together: one gets it', async () => {
  const people = await crowd(12);
  const item = await product('Shopping');
  await Product.updateOne({ _id: item._id }, { stock: 1 });
  const answers = await Promise.all(people.map((who) => who.post('/api/orders', orderBody([line(item._id)]))));
  assert.deepEqual([count(answers, 201), count(answers, 409)], [1, 11]);
  assert.deepEqual([await stockOf(item._id), await Order.countDocuments({ 'orderItems.product': item._id })], [0, 1]);
  assert.match(answers.find((answer) => answer.status === 409).body.message, /sold out/);
});

test('two carts with the same two last things: one person gets both, the other gets neither', async () => {
  const [a, b] = await crowd(2);
  const [x, y] = await Product.find({ serviceType: 'Grocery', choices: null, stock: { $gt: 1 } }).limit(2).lean();
  await Product.updateMany({ _id: { $in: [x._id, y._id] } }, { stock: 1 });
  const answers = await Promise.all([a.post('/api/orders', orderBody([line(x._id), line(y._id)])), b.post('/api/orders', orderBody([line(y._id), line(x._id)]))]);
  assert.deepEqual([count(answers, 201), await stockOf(x._id), await stockOf(y._id)], [1, 0, 0]);
});

test('a customer cancels at the moment the shop packs: one of them wins, and the stock agrees', async () => {
  const [buyer, admin] = [await person(), await person('admin')];
  const item = await product('Shopping');
  for (let round = 0; round < 4; round += 1) {
    const before = await stockOf(item._id);
    const { body: order } = await buyer.post('/api/orders', orderBody([line(item._id)]));
    await Promise.all([buyer.post(`/api/orders/${order._id}/cancel`), admin.patch(`/api/orders/${order._id}/status`, { status: 'Packed' })]);
    const { status } = await Order.findById(order._id).lean();
    assert.equal(await stockOf(item._id), status === 'Cancelled' ? before : before - 1, status);
    if (status !== 'Cancelled') await buyer.post(`/api/orders/${order._id}/cancel`);
    assert.equal(await stockOf(item._id), before);
  }
});

test('the last place on a delivery van goes to one person', async () => {
  const people = await crowd(5);
  const milk = await product('Grocery');
  const slot = (await request(app).get('/api/orders/slots')).body.at(-1).start;
  await Order.collection.insertMany(Array.from({ length: 19 }, () => ({ user: new User()._id, idempotencyKey: crypto.randomUUID(), slot: new Date(slot), status: 'Placed', orderItems: [] })));
  const answers = await Promise.all(people.map((who) => who.post('/api/orders', orderBody([line(milk._id)], { slot }))));
  assert.deepEqual([count(answers, 201), count(answers, 409)], [1, 4]);
  await Order.collection.deleteMany({ orderItems: [] });
});

test('one person cannot get past the limits by sending everything at once', async () => {
  const user = await person();
  const milk = await product('Grocery');
  const orders = await Promise.all(Array.from({ length: 10 }, () => user.post('/api/orders', orderBody([line(milk._id)]))));
  assert.equal(count(orders, 201), 5);
  const host = await person('seller');
  const place = await ownPlace(host, { stock: 50 });
  const stays = await Promise.all(Array.from({ length: 7 }, (_, i) => user.post('/api/bookings/stay', { service: place._id, checkIn: day(20 + i * 2), checkOut: day(21 + i * 2), guests: 1 })));
  assert.equal(count(stays, 201), 3);
  assert.equal((await StayNight.find({ product: place._id }).lean()).reduce((sum, row) => sum + row.booked, 0), 3, 'the refused ones hold no room');
  const visitor = await person();
  const service = String((await product('HomeService'))._id);
  const visits = await Promise.all(Array.from({ length: 7 }, (_, i) => visitor.post('/api/bookings/home-service', { service, scheduledFor: `${day(3 + i)}T06:30:00Z`, address: '4 Carter Road, Bandra' })));
  assert.equal(count(visits, 201), 3);
  const diner = await person();
  const kitchen = (await request(app).get('/api/products/businesses?businessType=Restaurant')).body[0]._id;
  const at = (await request(app).get(`/api/tables?kitchen=${kitchen}&day=${day(2)}`)).body.map((time) => time.at);
  const tables = await Promise.all(at.slice(0, 6).map((time) => diner.post('/api/tables', { kitchen, at: time, guests: 2, phone: '9820011223' })));
  assert.equal(count(tables, 201), 3);
  assert.equal((await TableHour.find({ _id: new RegExp(`^${kitchen}`) }).lean()).reduce((sum, row) => sum + row.taken, 0), 6);
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
  await Promise.all(Array.from({ length: 14 }, () => diner.post('/api/photos').set('Content-Type', 'image/png').send(png)));
  assert.equal(await Photo.countDocuments({ owner: diner.id }), 10);
});

test('the connection drops and the same booking is sent again: there is one', async () => {
  const [host, guest] = [await person('seller'), await person()];
  const place = await ownPlace(host);
  const body = { service: place._id, checkIn: day(5), checkOut: day(6), guests: 1, requestKey: crypto.randomUUID() };
  const [a, b] = await Promise.all([guest.post('/api/bookings/stay', body), guest.post('/api/bookings/stay', body)]);
  const c = await guest.post('/api/bookings/stay', body);
  assert.deepEqual([a.body._id, b.body._id], [c.body._id, c.body._id]);
  assert.deepEqual([await Booking.countDocuments({ user: guest.id }), (await StayNight.findOne({ product: place._id }).lean()).booked], [1, 1]);
  await guest.post(`/api/bookings/${c.body._id}/cancel`);
  assert.notEqual((await guest.post('/api/bookings/stay', body)).body._id, c.body._id, 'after cancelling, the same request is a new booking');
  const kitchen = (await request(app).get('/api/products/businesses?businessType=Restaurant')).body[1]._id;
  const at = (await request(app).get(`/api/tables?kitchen=${kitchen}&day=${day(3)}`)).body[0].at;
  const table = { kitchen, at, guests: 2, phone: '9820011223', requestKey: crypto.randomUUID() };
  await Promise.all([guest.post('/api/tables', table), guest.post('/api/tables', table)]);
  assert.equal(await Table.countDocuments({ user: guest.id }), 1);
});

test('the server stops half way: a room, a seat or a cancellation is never half done', async () => {
  const [host, guest] = [await person('seller'), await person()];
  const place = await ownPlace(host);
  const book = () => guest.post('/api/bookings/stay', { service: place._id, checkIn: day(5), checkOut: day(7), guests: 1 });
  const held = async () => (await StayNight.find({ product: place._id }).lean()).reduce((sum, row) => sum + row.booked, 0);
  const crash = (Model, name) => mock.method(Model, name, () => { throw new Error('the server stopped'); }, { times: 1 });
  crash(Booking, 'create');
  assert.equal((await book()).status, 500);
  assert.equal(await held(), 0);
  const { body: stay } = await book();
  assert.equal(await held(), 2);
  crash(StayNight, 'updateMany');
  assert.equal((await guest.post(`/api/bookings/${stay._id}/cancel`)).status, 500);
  assert.deepEqual([(await Booking.findById(stay._id).lean()).status, await held()], ['Confirmed', 2]);
  assert.equal((await guest.post(`/api/bookings/${stay._id}/cancel`)).status, 200);
  assert.equal(await held(), 0);
  mock.restoreAll();
});

test('a host cannot take away a room that a guest has already booked', async () => {
  const host = await person('seller');
  const place = await ownPlace(host);
  for (const guest of await crowd(2)) assert.equal((await guest.post('/api/bookings/stay', { service: place._id, checkIn: day(9), checkOut: day(10), guests: 1 })).status, 201);
  const refused = await host.put(`/api/seller/products/${place._id}`, { stock: 1 });
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /2 rooms/);
  assert.equal((await host.put(`/api/seller/products/${place._id}`, { stock: 2 })).status, 200);
  // Lowering and booking at the same moment: never more guests than rooms.
  const guests = await crowd(3);
  await Promise.all([host.put(`/api/seller/products/${place._id}`, { stock: 1 }), ...guests.map((guest) => guest.post('/api/bookings/stay', { service: place._id, checkIn: day(15), checkOut: day(16), guests: 1 }))]);
  const { booked } = (await StayNight.findOne({ product: place._id, night: day(15) }).lean()) || { booked: 0 };
  assert.ok(booked <= (await stockOf(place._id)));
});

test('a price that changed while someone was looking is shown before they book', async () => {
  const [host, guest] = [await person('seller'), await person()];
  const place = await ownPlace(host);
  const stay = (expectedTotal) => guest.post('/api/bookings/stay', { service: place._id, checkIn: day(5), checkOut: day(6), guests: 1, expectedTotal });
  await Product.updateOne({ _id: place._id }, { price: 2500 });
  const refused = await stay(2100);
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /₹2,625/);
  assert.equal((await stay(2625)).status, 201);
  const auto = await Product.findOne({ serviceType: 'Ride', category: 'Auto' }).lean();
  const trip = { pickup: BANDRA, drop: AIRPORT };
  const { fare } = (await request(app).post('/api/bookings/ride-quote').send(trip)).body.options.find((option) => option.category === 'Auto');
  assert.equal((await guest.post('/api/bookings/ride', { ...trip, service: auto._id, expectedTotal: fare - 20 })).status, 409);
  assert.equal((await guest.post('/api/bookings/ride', { ...trip, service: auto._id, expectedTotal: fare })).status, 201);
  const visit = await product('HomeService');
  assert.equal((await guest.post('/api/bookings/home-service', { service: visit._id, scheduledFor: `${day(3)}T06:30:00Z`, address: '4 Carter Road, Bandra', expectedTotal: visit.price - 1 })).status, 409);
});

test('an admin approves only the listing they looked at', async () => {
  const [seller, admin] = [await person('seller'), await person('admin')];
  const { body: lamp } = await seller.post('/api/seller/products', { name: 'Clay lamp', description: 'A small lamp, thrown by hand.', price: 300, category: 'Home', images: ['https://images.example.com/a.jpg'], stock: 5 });
  const seen = (await admin.get('/api/admin/listings')).body.find((row) => row._id === lamp._id).updatedAt;
  await seller.put(`/api/seller/products/${lamp._id}`, { description: 'Something else entirely, not allowed here.' });
  assert.equal((await admin.patch(`/api/admin/listings/${lamp._id}`, { approve: true, seen })).status, 409);
  const now = (await admin.get('/api/admin/listings')).body.find((row) => row._id === lamp._id).updatedAt;
  assert.equal((await admin.patch(`/api/admin/listings/${lamp._id}`, { approve: true, seen: now })).status, 200);
});

test('two admins remove each other at the same moment: one of them stays', async () => {
  const [a, b] = [await person('admin'), await person('admin')];
  const answers = await Promise.all([a.patch(`/api/admin/users/${b.id}`, { role: 'user' }), b.patch(`/api/admin/users/${a.id}`, { role: 'user' })]);
  assert.equal(count(answers, 200), 1);
  assert.equal(await User.countDocuments({ _id: { $in: [a.id, b.id] }, role: 'admin' }), 1);
});

test('two quick taps are both kept', async () => {
  const [user, host] = [await person(), await person('seller')];
  const { _id } = (await user.post('/api/doses', { name: 'Iron', times: ['morning', 'noon', 'evening', 'night'] })).body;
  await Promise.all(['morning', 'noon', 'evening', 'night'].map((time) => user.put(`/api/doses/${_id}/taken`, { time, taken: true })));
  assert.deepEqual((await user.get('/api/doses')).body[0].taken.sort(), ['evening', 'morning', 'night', 'noon']);
  await user.put(`/api/doses/${_id}/taken`, { time: 'noon', taken: false });
  assert.equal((await user.get('/api/doses')).body[0].taken.length, 3);
  const place = await ownPlace(host);
  const block = (from, to, blocked = true) => host.put(`/api/seller/products/${place._id}/blocked`, { from: day(from), to: day(to), blocked });
  await Promise.all([block(10, 11), block(12, 13), block(14, 16)]);
  assert.deepEqual((await Product.findById(place._id).lean()).blocked, [day(10), day(12), day(14), day(15)]);
  assert.deepEqual((await block(12, 15, false)).body.blocked, [day(10), day(15)]);
});

test('a passenger cancels at the moment a captain accepts: both see the same thing', async () => {
  const [rider, captain] = [await person(), await person('captain')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const service = String((await product('Ride'))._id);
  for (let round = 0; round < 3; round += 1) {
    const { body: ride } = await rider.post('/api/bookings/ride', { service, pickup: BANDRA, drop: AIRPORT });
    await Promise.all([rider.post(`/api/bookings/${ride._id}/cancel`), captain.post(`/api/captain/jobs/${ride._id}/accept`)]);
    const { status } = await Booking.findById(ride._id).lean();
    const mine = (await captain.get('/api/captain/jobs')).body.mine.map((job) => job._id);
    assert.equal(mine.includes(ride._id), status !== 'Cancelled');
    if (status !== 'Cancelled') await rider.post(`/api/bookings/${ride._id}/cancel`);
  }
});
