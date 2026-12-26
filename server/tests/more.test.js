const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody, PASSWORD } = require('./helpers');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Booking = require('../models/Booking');
const User = require('../models/User');
const Prescription = require('../models/Prescription');
const { deals, isDeal, priced, minutesIn } = require('../services/pricing');

before(start);
after(stop);

const PointsEntry = require('../models/PointsEntry');

const line = (p, qty = 1, choice) => ({ product: String(p._id), qty, choice });
const pointsOf = async (who) => (await User.findById(who.id)).points;
const deliver = async (admin, id) => {
  for (const status of ['Packed', 'Out for delivery', 'Delivered']) await admin.patch(`/api/orders/${id}/status`, { status });
};
const JPEG = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(200, 7)]);
const upload = (who, file, type = 'image/jpeg') => who.post('/api/prescriptions').set('Content-Type', type).send(file);

test('a choice can cost more, and the server adds it', async () => {
  const user = await person();
  const pizza = await product('Food', { name: 'Farmhouse pizza', choices: { $ne: null } });
  const quote = async (choice) => (await user.post('/api/orders/quote', { items: [line(pizza, 2, choice)] })).body;
  assert.equal((await quote('Medium, Mild')).itemsPrice, pizza.price * 2);
  assert.equal((await quote('Large, Hot')).itemsPrice, (pizza.price + 160) * 2);
  assert.equal((await user.post('/api/orders/quote', { items: [line(pizza, 1, 'Huge, Hot')] })).status, 409);
});

test('today\'s deals cost the same everywhere, and sellers are left alone', async (t) => {
  deals.on = true;
  t.after(() => { deals.on = false; });
  const user = await person();
  const { products } = (await request(app).get('/api/products?deal=1&limit=48')).body;
  assert.ok(products.length > 0);
  for (const p of products) {
    assert.ok(p.price < p.was && Date.parse(p.dealEnds) > Date.now());
    assert.ok(['Shopping', 'Grocery'].includes(p.serviceType));
  }
  const deal = products.find((p) => !p.choices);
  if (deal) assert.equal((await user.post('/api/orders/quote', { items: [line(deal)] })).body.itemsPrice, deal.price);
  const own = { _id: products[0]._id, serviceType: 'Shopping', price: 100, seller: user.id };
  assert.equal(isDeal(own), false);
  assert.equal(priced(own).price, 100);
});

test('points are earned on delivery, spent once, and given back', async () => {
  const [user, admin] = [await person(), await person('admin')];
  const item = await product('Shopping', { price: { $gte: 1000 } });
  const first = (await user.post('/api/orders', orderBody([line(item)]))).body;
  assert.equal(await pointsOf(user), 0);
  await deliver(admin, first._id);
  const earned = Math.floor(item.price / 50);
  assert.equal(await pointsOf(user), earned);

  const quote = (await user.post('/api/orders/quote', { items: [line(item)], usePoints: true })).body;
  assert.equal(quote.pointsUsed, earned);
  const two = await Promise.all([1, 2].map(() => user.post('/api/orders', orderBody([line(item)], { usePoints: true, expectedTotal: quote.totalPrice }))));
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409], 'the same points cannot pay twice');
  assert.equal(await pointsOf(user), 0);
  const paid = two.find((r) => r.status === 201).body;
  assert.equal(paid.totalPrice, quote.totalPrice);
  await user.post(`/api/orders/${paid._id}/cancel`);
  assert.equal(await pointsOf(user), earned);

  await user.post(`/api/orders/${first._id}/return`, { reason: 'It does not fit.' });
  await admin.patch(`/api/orders/${first._id}/return`, { accept: true });
  assert.equal(await pointsOf(user), 0, 'a returned order takes its points back');
  const entries = await PointsEntry.find({ user: user.id }).lean();
  assert.equal(entries.reduce((sum, entry) => sum + entry.amount, 0), 0, 'the history adds up to the balance');
  assert.deepEqual([...new Set(entries.map((entry) => entry.reason))].sort(), ['earned', 'returned', 'spent']);

  await User.updateOne({ _id: user.id }, { points: 1_000_000 });
  const capped = (await user.post('/api/orders/quote', { items: [line(item)], usePoints: true })).body;
  assert.equal(capped.pointsUsed, Math.floor(item.price / 2), 'points pay for at most half');
});

test('gift wrap has a fee and a message, and an order says when it arrives', async () => {
  const user = await person();
  const item = await product('Pharmacy');
  const plain = (await user.post('/api/orders', orderBody([line(item)]))).body;
  const gift = (await user.post('/api/orders', orderBody([line(item)], { gift: { message: 'Get well soon' } }))).body;
  assert.equal(gift.totalPrice - plain.totalPrice, 40);
  assert.equal(gift.gift.message, 'Get well soon');
  const wait = (Date.parse(plain.eta) - Date.now()) / 60_000;
  assert.ok(wait > 28 && wait < 32, `about 30 minutes, got ${wait}`);
  assert.deepEqual(['25 mins', '2 to 4 days', '1 hour', '', 'Tomorrow'].map(minutesIn), [25, 5760, 60, 1440, 1440]);
});

test('a prescription medicine needs an approved prescription', async () => {
  const [user, stranger, admin] = [await person(), await person(), await person('admin')];
  const medicine = await product('Pharmacy', { needsPrescription: true });
  const order = () => user.post('/api/orders', orderBody([line(medicine)]));
  assert.equal((await user.post('/api/orders/quote', { items: [line(medicine)] })).body.prescriptionMissing, medicine.name);
  assert.equal((await order()).status, 409);

  assert.equal((await upload(user, Buffer.from('<svg onload=alert(1)>'), 'image/svg+xml')).status, 400);
  assert.equal((await upload(user, Buffer.from('<script>alert(1)</script>'))).status, 400, 'the content is checked, not the label');
  assert.equal((await upload(user, Buffer.concat([JPEG, Buffer.alloc(1_100_000)]))).status, 413);
  const { status, body } = await upload(user, JPEG);
  assert.equal(status, 201);

  const image = `/api/prescriptions/${body._id}/image`;
  assert.equal((await stranger.get(image)).status, 404);
  assert.equal((await request(app).get(image)).status, 401);
  const seen = await user.get(image);
  assert.equal(seen.headers['content-type'], 'image/jpeg');
  assert.equal(seen.body.length, JPEG.length);
  assert.equal(JSON.stringify((await user.get('/api/prescriptions')).body).includes('image"'), false);
  assert.equal((await user.patch(`/api/prescriptions/${body._id}`, { approve: true })).status, 403, 'nobody approves their own');
  assert.equal((await user.get('/api/prescriptions/waiting')).status, 403);

  assert.equal((await order()).status, 409, 'waiting is not enough');
  const other = await product('Pharmacy', { needsPrescription: true, _id: { $ne: medicine._id } });
  const chemist = await person('pharmacist');
  const approve = (ids, packs = 2) => chemist.patch(`/api/prescriptions/${body._id}`, { approve: true, medicines: ids.map((id) => ({ product: id, packs })) });
  assert.equal((await approve([])).status, 400, 'an approval names its medicines');
  assert.equal((await approve([String((await product('Grocery'))._id)])).status, 400);
  assert.equal((await user.get('/api/prescriptions/medicines')).status, 403);
  assert.equal((await approve([String(medicine._id)])).status, 200);
  assert.equal((await user.post('/api/orders', orderBody([line(medicine), line(other)]))).status, 409, 'one approval does not cover another medicine');
  assert.equal((await admin.patch(`/api/prescriptions/${body._id}`, { approve: false })).status, 409);
  const first = await order();
  assert.equal(first.status, 201);
  assert.equal((await user.post('/api/orders', orderBody([line(medicine, 2)]))).status, 409, 'only one pack is left');
  assert.equal((await order()).status, 201);
  assert.equal((await order()).status, 409, 'both packs are used');
  await user.post(`/api/orders/${first.body._id}/cancel`);
  const twice = await Promise.all([order(), order()]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409], 'cancelling gives one pack back, once');
  await Prescription.updateOne({ _id: body._id }, { until: new Date(Date.now() - 1000) });
  assert.equal((await order()).status, 409, 'an old approval does not count');
});

test('points spent before a return are still owed', async () => {
  const [user, admin] = [await person(), await person('admin')];
  const item = await product('Shopping', { price: { $gte: 2500 } });
  const first = (await user.post('/api/orders', orderBody([line(item)]))).body;
  await deliver(admin, first._id);
  const earned = await pointsOf(user);
  await user.post('/api/orders', orderBody([line(await product('Shopping', { price: { $gte: 2500 }, _id: { $ne: item._id } }))], { usePoints: true }));
  assert.equal(await pointsOf(user), 0);
  await user.post(`/api/orders/${first._id}/return`, { reason: 'It does not fit.' });
  await admin.patch(`/api/orders/${first._id}/return`, { accept: true });
  assert.equal(await pointsOf(user), -earned);
  const quote = (await user.post('/api/orders/quote', { items: [line(item)], usePoints: true })).body;
  assert.equal(quote.pointsUsed, 0, 'a debt never raises or lowers a price');
});

test('an order that fails half way changes nothing', async () => {
  const user = await person('user', { points: 50 });
  const item = await product('Grocery');
  const PointsModel = PointsEntry;
  const real = PointsModel.create;
  PointsModel.create = async () => { throw new Error('the server stopped here'); };
  const answer = await user.post('/api/orders', orderBody([line(item, 2)], { usePoints: true }));
  PointsModel.create = real;
  assert.equal(answer.status, 500);
  assert.equal((await Product.findById(item._id).lean()).stock, item.stock);
  assert.equal(await pointsOf(user), 50);
  assert.equal(await Order.countDocuments({ user: user.id }), 0);
});

test('the medicine checklist starts fresh each day and is private', async () => {
  const [user, stranger] = [await person(), await person()];
  assert.equal((await user.post('/api/doses', { name: 'Vitamin D', times: [] })).status, 400);
  const { body } = await user.post('/api/doses', { name: 'Vitamin D', times: ['night', 'morning'] });
  assert.equal((await stranger.put(`/api/doses/${body._id}/taken`, { time: 'morning', taken: true })).status, 404);
  await user.put(`/api/doses/${body._id}/taken`, { time: 'morning', taken: true });
  await user.put(`/api/doses/${body._id}/taken`, { time: 'morning', taken: true });
  const [dose] = (await user.get('/api/doses')).body;
  assert.deepEqual([dose.times, dose.taken], [['morning', 'night'], ['morning']]);
  await user.put(`/api/doses/${body._id}/taken`, { time: 'morning', taken: false });
  assert.deepEqual((await user.get('/api/doses')).body[0].taken, []);
  await stranger.del(`/api/doses/${body._id}`);
  assert.equal((await user.get('/api/doses')).body.length, 1);
});

test('shopping lists are kept, priced as of today, and removed', async () => {
  const user = await person();
  const milk = await product('Grocery');
  assert.equal((await user.post('/api/cart/lists', { name: 'Sunday', items: [] })).status, 400);
  const [list] = (await user.post('/api/cart/lists', { name: 'Sunday', items: [line(milk, 3)] })).body;
  assert.equal(list.items[0].qty, 3);
  assert.equal(list.items[0].product.name, milk.name);
  assert.equal((await user.del(`/api/cart/lists/${list._id}`)).body.length, 0);
});

test('things ordered together are suggested', async () => {
  const user = await person();
  const [a, b] = [await product('Grocery'), await product('Pharmacy')];
  await user.post('/api/orders', orderBody([line(a), line(b)]));
  const { body } = await request(app).get(`/api/products/${a._id}/together`);
  assert.ok(body.some((p) => p._id === String(b._id)));
  assert.ok(!body.some((p) => p._id === String(a._id)));
});

test('a captain shares where they are only during the job', async () => {
  const [rider, captain, other] = [await person(), await person('captain'), await person('captain')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const ride = { service: String((await product('Ride'))._id), pickup: { address: 'Bandra station', lat: 19.0544, lng: 72.8406 }, drop: { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 } };
  const { body } = await rider.post('/api/bookings/ride', ride);
  const job = `/api/captain/jobs/${body._id}`;
  const here = { lat: 19.06, lng: 72.85 };
  await captain.post(`${job}/accept`);
  assert.equal((await captain.put(`${job}/location`, here)).status, 409, 'not yet on the way');
  await captain.post(`${job}/advance`);
  assert.equal((await other.put(`${job}/location`, here)).status, 409);
  assert.equal((await captain.put(`${job}/location`, here)).status, 204);
  assert.equal((await rider.get(`/api/bookings/${body._id}`)).body.captainAt.lat, 19.06);
  await captain.post(`${job}/advance`, { pin: body.pin });
  await captain.post(`${job}/advance`);
  const done = (await rider.get(`/api/bookings/${body._id}`)).body;
  assert.equal(done.captainAt, undefined, 'forgotten when the ride ends');
  assert.equal(await pointsOf(rider), Math.floor(body.totalPrice / 50));
});

test('asking for the same person offers them the visit first', async () => {
  const [user, known, other] = [await person(), await person('captain'), await person('captain')];
  for (const c of [known, other]) await c.put('/api/captain/duty', { onDuty: true });
  const service = String((await product('HomeService'))._id);
  const day = new Date(Date.now() + 2 * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const past = await Booking.create({ user: user.id, captain: known.id, service, serviceName: 'Tap repair', bookingType: 'HomeService', status: 'Completed', totalPrice: 249 });
  const { body } = await user.post('/api/bookings/home-service', { service, scheduledFor: `${day}T06:30:00Z`, address: '4 Carter Road, Bandra', again: String(past._id) });
  const sees = async (who) => (await who.get('/api/captain/jobs')).body.open.some((job) => job._id === body._id);
  assert.deepEqual([await sees(known), await sees(other)], [true, false]);
  assert.equal((await other.post(`/api/captain/jobs/${body._id}/accept`)).status, 409);
  await Booking.updateOne({ _id: body._id }, { createdAt: new Date(Date.now() - 3 * 3_600_000) }, { timestamps: false, overwriteImmutable: true });
  assert.equal(await sees(other), true, 'after two hours everyone may take it');
});

test('a host lists a place and sees only their own guests', async () => {
  const [host, rival, guest] = [await person('seller'), await person('seller'), await person()];
  const place = { name: 'Mango tree cottage', description: 'Two rooms under a mango tree.', price: 2400, category: 'Rooms', serviceType: 'Stay', images: ['https://images.example.com/a.jpg'], stock: 1 };
  assert.equal((await host.post('/api/seller/products', place)).status, 400, 'where and how many guests');
  const { body } = await host.post('/api/seller/products', { ...place, place: 'Alibaug', maxGuests: 4, amenities: ['Garden'] });
  await approveListings();
  const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
  assert.equal((await guest.post('/api/bookings/stay', { service: body._id, checkIn: day(5), checkOut: day(7), guests: 3 })).status, 201);
  const [coming] = (await host.get('/api/seller/bookings')).body;
  assert.deepEqual([coming.guests, coming.nights], [3, 2]);
  assert.equal((await rival.get('/api/seller/bookings')).body.length, 0);
  assert.equal((await host.post('/api/auth/delete', { password: PASSWORD })).status, 409, 'guests are coming');
  assert.equal((await rival.post('/api/auth/delete', { password: PASSWORD })).status, 204);
});

test('the help desk is a private conversation', async () => {
  const [user, stranger, admin] = [await person(), await person(), await person('admin')];
  const { body } = await user.post('/api/help', { subject: 'Late order', text: 'It has not come yet.' });
  assert.equal((await stranger.post(`/api/help/${body._id}/messages`, { text: 'Hello' })).status, 404);
  assert.equal((await stranger.get('/api/help/all')).status, 403);
  assert.equal((await stranger.post('/api/help', { subject: 'Mine?', text: 'Look at this order.', order: '0123456789abcdef01234567' })).status, 404);
  assert.ok((await admin.get('/api/help/all')).body.some((t) => t._id === body._id));
  await admin.post(`/api/help/${body._id}/messages`, { text: 'It arrives in ten minutes.' });
  const [ticket] = (await user.get('/api/help')).body;
  assert.deepEqual(ticket.messages.map((m) => m.from), ['customer', 'team']);
  assert.match((await user.get('/api/notices')).body.notices[0].text, /help desk answered/);
  assert.equal((await stranger.post(`/api/help/${body._id}/close`)).status, 404);
  assert.equal((await user.post(`/api/help/${body._id}/close`)).status, 204);
});

test('people can take their data with them and leave', async () => {
  const [user, admin] = [await person('user', { phone: '9800000000' }), await person('admin')];
  const { body: order } = await user.post('/api/orders', orderBody([line(await product('Grocery'))], { note: 'Ring twice' }));
  await upload(user, JPEG);
  const data = (await user.get('/api/auth/export')).body;
  assert.equal(data.orders.length, 1);
  assert.equal(data.prescriptions.length, 1);
  assert.equal(JSON.stringify(data).includes('password'), false);

  assert.equal((await user.post('/api/auth/delete', { password: 'wrong' })).status, 400);
  assert.equal((await user.post('/api/auth/delete', { password: PASSWORD })).status, 409, 'an order is on its way');
  await user.post(`/api/orders/${order._id}/cancel`);
  assert.equal((await admin.post('/api/auth/delete', { password: PASSWORD })).status, 409);
  assert.equal((await user.post('/api/auth/delete', { password: PASSWORD })).status, 204);
  assert.equal((await user.get('/api/auth/me')).status, 401);
  const left = await User.findById(user.id).lean();
  assert.equal(JSON.stringify(left).includes(user.email), false);
  assert.equal(left.phone, undefined);
  const kept = await Order.findById(order._id).lean();
  assert.deepEqual([kept.shippingAddress.address, kept.note], ['Removed', undefined]);
  assert.equal(await Prescription.countDocuments({ user: user.id }), 0);
  assert.equal((await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.8.8.8').send({ email: user.email, password: PASSWORD })).status, 401);
});

test('a new database sets itself up', async () => {
  const env = require('../config/env');
  const Setting = require('../models/Setting');
  assert.equal(await Setting.countDocuments({ _id: 'jwt' }), 0, 'a secret from the settings is never copied to the database');
  assert.ok(env.jwtSecret.length >= 32);
  assert.ok((await Product.countDocuments()) > 90);
});
