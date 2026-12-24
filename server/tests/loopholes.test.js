const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody, PASSWORD } = require('./helpers');
const Booking = require('../models/Booking');
const Captain = require('../models/Captain');
const Offer = require('../models/Offer');
const Order = require('../models/Order');
const Photo = require('../models/Photo');
const Product = require('../models/Product');
const RepeatOrder = require('../models/RepeatOrder');
const User = require('../models/User');
const { mondayOf, balance } = require('../services/payouts');
const { runRepeats } = require('../services/repeats');
const { taxRate } = require('../services/pricing');

before(start);
after(stop);

const line = (id, qty = 1, choice) => ({ product: String(id), qty, choice });
const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const oid = (id) => new Product.base.Types.ObjectId(String(id));
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
const LISTING = { name: 'Clay lamp', description: 'A small lamp, thrown by hand.', price: 1000, category: 'Home', images: ['https://images.example.com/a.jpg'], stock: 50 };
const list = async (seller, extra = {}) => {
  const { body } = await seller.post('/api/seller/products', { ...LISTING, ...extra });
  await approveListings();
  return body;
};
const move = async (who, id, upTo = 'Delivered', pin) => {
  let last;
  for (const status of ['Packed', 'Out for delivery', 'Delivered']) {
    last = await who.patch(`/api/orders/${id}/status`, { status, ...(status === 'Delivered' && { pin }) });
    if (status === upTo) break;
  }
  return last;
};
const visitBody = async (extra = {}) => {
  const service = await product('HomeService');
  return { service: String(service._id), scheduledFor: `${day(3)}T06:30:00Z`, address: '4 Carter Road, Bandra', ...extra };
};
/** A home visit that a captain has taken and started. */
const startedVisit = async (user, captain) => {
  await captain.put('/api/captain/duty', { onDuty: true });
  const { body } = await user.post('/api/bookings/home-service', await visitBody());
  const job = `/api/captain/jobs/${body._id}`;
  await captain.post(`${job}/accept`);
  await captain.post(`${job}/advance`);
  return { body, job };
};

test('a seller needs the PIN from the customer, and only the customer can see it', async () => {
  const [seller, buyer, admin] = [await person('seller'), await person(), await person('admin')];
  const lamp = await list(seller);
  const { body: order } = await buyer.post('/api/orders', orderBody([line(lamp._id)]));
  assert.match(order.pin, /^\d{4}$/);
  assert.equal(order.phone.length, 10);
  await move(seller, order._id, 'Out for delivery');
  for (const [who, url] of [[seller, `/api/orders/${order._id}`], [admin, `/api/orders/${order._id}`], [seller, '/api/seller/orders'], [admin, '/api/orders']]) {
    assert.equal(JSON.stringify((await who.get(url)).body).includes('"pin"'), false, url);
  }
  const deliver = (pin) => seller.patch(`/api/orders/${order._id}/status`, { status: 'Delivered', pin });
  const wrong = order.pin === '0000' ? '1111' : '0000';
  assert.equal((await deliver(undefined)).status, 400);
  for (let i = 0; i < 4; i += 1) assert.equal((await deliver(wrong)).status, 400);
  assert.equal((await deliver(order.pin)).status, 409, 'five guesses, then the help desk');
  await Order.updateOne({ _id: order._id }, { pinMisses: 0 });
  const done = await deliver(order.pin);
  assert.deepEqual([done.status, done.body.status, 'pin' in done.body], [200, 'Delivered', false]);
});

test('whoever collects the cash hands over the rest, so a fake sale earns nothing', async () => {
  const [seller, buyer, admin] = [await person('seller'), await person(), await person('admin')];
  const lamp = await list(seller);
  assert.equal((await seller.post('/api/orders', orderBody([line(lamp._id)]))).status, 409, 'not their own listing');
  const own = (await buyer.post('/api/orders', orderBody([line(lamp._id, 2)]))).body;
  await move(seller, own._id, 'Delivered', own.pin);
  assert.equal(await balance('seller', oid(seller.id)), -own.taxPrice, 'they have the cash, and owe its tax');
  const towns = (await buyer.post('/api/orders', orderBody([line(lamp._id)]))).body;
  await move(admin, towns._id);
  assert.equal(await balance('seller', oid(seller.id)), 1000 - own.taxPrice, 'the town has this cash, and owes the price');
});

test('a host is paid by the guest, so the town is only owed the tax', async () => {
  const [host, guest] = [await person('seller'), await person()];
  const place = await list(host, { serviceType: 'Stay', category: 'Rooms', price: 2000, place: 'Alibaug', maxGuests: 2 });
  const { body: stay } = await guest.post('/api/bookings/stay', { service: place._id, checkIn: day(4), checkOut: day(6), guests: 2 });
  assert.deepEqual([stay.taxPrice, stay.totalPrice], [200, 4200]);
  await Booking.updateOne({ _id: stay._id }, { dates: { checkIn: new Date(Date.now() - 3 * 86_400_000), checkOut: new Date(Date.now() - 86_400_000) } });
  assert.equal(await balance('seller', oid(host.id)), -200);
  assert.equal((await guest.post(`/api/products/${place._id}/reviews`, { rating: 4, comment: 'Slept very well.' })).status, 201, 'a guest can review where they stayed');
});

test('nobody deletes their account while they owe the town', async () => {
  const [captain, admin] = [await person('captain'), await person('admin')];
  const then = new Date(Date.parse(mondayOf(2)) + 86_400_000);
  await Booking.create({ user: admin.id, captain: captain.id, service: admin.id, serviceName: 'Auto', bookingType: 'Ride', status: 'Completed', totalPrice: 500, completedAt: then });
  const leave = () => captain.post('/api/auth/delete', { password: PASSWORD });
  const refused = await leave();
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /₹100/);
  await User.updateOne({ _id: captain.id }, { role: 'user' });
  assert.equal((await leave()).status, 409, 'the debt stays when the role goes');
  await admin.post('/api/admin/payouts', { person: captain.id, kind: 'captain', week: mondayOf(2) });
  assert.equal((await leave()).status, 204);
});

test('a code works once for a phone number, whatever the account', async () => {
  const [a, b] = [await person(), await person()];
  await Offer.create({ code: 'ONEPHONE', text: 'A tenth off anything', percent: 10, maxOff: 50 });
  const milk = (await product('Grocery'))._id;
  const order = (who, phone) => who.post('/api/orders', orderBody([line(milk)], { code: 'ONEPHONE', phone }));
  const first = await order(a, '+91 98200 11223');
  assert.deepEqual([first.status, first.body.phone], [201, '9820011223']);
  assert.equal((await order(b, '09820011223')).status, 409);
  assert.equal((await order(b, '12345')).status, 400);
  const both = await Promise.all([order(b, '9820011224'), order(await person(), '9820011224')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
});

test('one person cannot hold everything without paying', async () => {
  const user = await person();
  const milk = (await product('Grocery'))._id;
  for (let i = 0; i < 5; i += 1) assert.equal((await user.post('/api/orders', orderBody([line(milk)]))).status, 201);
  assert.equal((await user.post('/api/orders', orderBody([line(milk)]))).status, 409);
  const stay = String((await product('Stay', { stock: { $gte: 1 } }))._id);
  const book = (n) => user.post('/api/bookings/stay', { service: stay, checkIn: day(n), checkOut: day(n + 1), guests: 1 });
  for (const n of [40, 50, 60]) assert.equal((await book(n)).status, 201);
  assert.equal((await book(70)).status, 409);
});

test('customers cannot use up the room for shop pictures', async () => {
  const [seller, user] = [await person('seller'), await person()];
  const send = (who) => who.post('/api/photos').set('Content-Type', 'image/png').send(PNG);
  const full = await Photo.create({ owner: user.id, image: PNG, bytes: 100_000_000, type: 'image/png' });
  assert.equal((await send(user)).status, 503);
  assert.equal((await send(seller)).status, 201);
  await full.deleteOne();
  for (let i = 0; i < 10; i += 1) assert.equal((await send(user)).status, 201);
  assert.equal((await send(user)).status, 409, 'ten each');
});

test('a suspended seller sells nothing until they are back', async () => {
  const [seller, admin] = [await person('seller'), await person('admin')];
  const lamp = await list(seller);
  const seen = async () => (await request(app).get(`/api/products/${lamp._id}`)).status;
  const next = (await seller.post('/api/seller/products', { ...LISTING, name: 'Second lamp' })).body;
  await admin.patch(`/api/admin/users/${seller.id}`, { status: 'suspended' });
  assert.equal((await admin.patch(`/api/admin/listings/${next._id}`, { approve: true })).status, 409);
  assert.equal(await seen(), 404);
  await admin.patch(`/api/admin/users/${seller.id}`, { status: 'active' });
  assert.equal(await seen(), 200);
});

test('only people who had an item rate it, and an admin can take a review away', async () => {
  const [buyer, stranger, admin] = [await person(), await person(), await person('admin')];
  const milk = String((await product('Grocery'))._id);
  const review = (who, rating) => who.post(`/api/products/${milk}/reviews`, { rating, comment: 'Something to say.' });
  assert.equal((await review(stranger, 1)).status, 403);
  await move(admin, (await buyer.post('/api/orders', orderBody([line(milk)]))).body._id);
  assert.equal((await review(buyer, 2)).status, 201);
  const { reviews } = (await request(app).get(`/api/products/${milk}/reviews`)).body;
  assert.equal((await stranger.del(`/api/admin/reviews/${reviews[0]._id}`)).status, 403);
  assert.equal((await admin.del(`/api/admin/reviews/${reviews[0]._id}`)).status, 204);
  const { rating, numReviews } = await Product.findById(milk).lean();
  assert.deepEqual([rating, numReviews], [0, 0]);
  const { body: question } = await stranger.post(`/api/products/${milk}/questions`, { question: 'Something rude?' });
  assert.equal((await admin.del(`/api/admin/questions/${question._id}`)).status, 204);
});

test('the pharmacist is told when the same photo was sent before', async () => {
  const [a, b, chemist] = [await person(), await person(), await person('pharmacist')];
  const send = (who, last) => who.post('/api/prescriptions').set('Content-Type', 'image/png').send(Buffer.concat([PNG, Buffer.from([last])]));
  const [first, second, other] = [await send(a, 201), await send(b, 201), await send(b, 202)];
  const { body } = await chemist.get('/api/prescriptions/waiting');
  const times = (sent) => body.find((item) => item._id === sent.body._id).sentBefore;
  assert.deepEqual([times(first), times(second), times(other)], [1, 1, 0]);
  assert.equal(JSON.stringify(body).includes('print'), false);
});

test('a home visit starts with a PIN, and only for someone with the skill', async () => {
  const [user, worker, driver] = [await person(), await person('captain'), await person('captain')];
  const wanted = await visitBody();
  const { category } = await Product.findById(wanted.service).lean();
  await Captain.updateOne({ user: driver.id }, { skills: ['Ride'], onDuty: true });
  await Captain.updateOne({ user: worker.id }, { skills: [category], onDuty: true });
  assert.equal((await user.post('/api/bookings/home-service', { ...wanted, worker: driver.id })).status, 400);
  const { body } = await user.post('/api/bookings/home-service', wanted);
  const sees = async (who) => (await who.get('/api/captain/jobs')).body.open.some((job) => job._id === body._id);
  assert.deepEqual([await sees(worker), await sees(driver)], [true, false]);
  const job = `/api/captain/jobs/${body._id}`;
  assert.equal((await driver.post(`${job}/accept`)).status, 409);
  await worker.post(`${job}/accept`);
  await worker.post(`${job}/advance`);
  assert.equal((await worker.post(`${job}/advance`)).status, 400, 'nobody can say they came without it');
  assert.equal((await worker.post(`${job}/advance`, { pin: body.pin })).body.status, 'In-Progress');
});

test('an extra cost is added only when the customer agrees, and the worker keeps it', async () => {
  const [user, stranger, worker] = [await person(), await person(), await person('captain')];
  const { body, job } = await startedVisit(user, worker);
  const ask = (price) => worker.post(`${job}/extras`, { what: 'New tap', price });
  assert.equal((await ask(400)).status, 409, 'not before the work has started');
  await worker.post(`${job}/advance`, { pin: body.pin });
  const { extras } = (await ask(400)).body;
  await ask(9000);
  assert.equal((await worker.post(`${job}/advance`)).status, 409, 'not finished while a question is open');
  const answer = (who, id, agree) => who.post(`/api/bookings/${body._id}/extras/${id}`, { agree });
  assert.equal((await answer(stranger, extras[0]._id, true)).status, 409);
  const yes = await Promise.all([answer(user, extras[0]._id, true), answer(user, extras[0]._id, true)]);
  assert.deepEqual(yes.map((r) => r.status).sort(), [200, 409], 'added once');
  const second = (await user.get(`/api/bookings/${body._id}`)).body.extras[1];
  assert.equal((await answer(user, second._id, false)).body.totalPrice, body.totalPrice + 400);
  const done = (await worker.post(`${job}/advance`)).body;
  assert.equal(done.payout, Math.round(body.totalPrice * 0.8) + 400);
  assert.equal(await balance('captain', oid(worker.id)), Math.round(body.totalPrice * 0.8) - body.totalPrice);
});

test('nobody is stuck with a captain who does not come', async () => {
  const [user, first, next] = [await person(), await person('captain'), await person('captain')];
  const { body, job } = await startedVisit(user, first);
  assert.equal((await user.post(`/api/bookings/${body._id}/cancel`)).status, 409, 'they have just set off');
  assert.equal((await first.post(`${job}/release`)).status, 204);
  const sees = async (who) => (await who.get('/api/captain/jobs')).body.open.some((open) => open._id === body._id);
  await next.put('/api/captain/duty', { onDuty: true });
  assert.deepEqual([await sees(first), await sees(next)], [false, true]);
  await next.post(`${job}/accept`);
  await Booking.updateOne({ _id: body._id }, { $set: { 'statusHistory.$[].at': new Date(Date.now() - 11 * 60_000) } });
  await next.post(`${job}/advance`);
  assert.equal((await user.post(`/api/bookings/${body._id}/cancel`)).status, 409, 'the next one gets ten minutes too');
  await Booking.updateOne({ _id: body._id }, { $set: { 'statusHistory.$[].at': new Date(Date.now() - 11 * 60_000) } });
  assert.equal((await user.post(`/api/bookings/${body._id}/cancel`)).status, 200);
});

test('hot food does not wait for a parcel, and the rest of the cart stays', async () => {
  const user = await person();
  const [dish, milk, ball] = [await product('Food'), await product('Grocery'), await product('Shopping')];
  await user.post('/api/cart', { items: [line(dish._id), line(milk._id), line(ball._id)] });
  assert.equal((await user.post('/api/orders', orderBody([line(dish._id), line(ball._id)]))).status, 409);
  const { body } = await user.post('/api/orders', orderBody([line(dish._id)]));
  assert.ok(Date.parse(body.eta) - Date.now() < 2 * 3_600_000);
  assert.deepEqual((await user.get('/api/cart')).body.items.map((item) => item.product._id).sort(), [String(milk._id), String(ball._id)].sort());
});

test('each thing is taxed at its own rate, after its share of an offer', async () => {
  const rate = (serviceType, category, price) => taxRate({ serviceType, category, price });
  assert.deepEqual([rate('Grocery', 'Vegetables', 35), rate('Grocery', 'Dairy', 68), rate('Food', 'Pizza', 400), rate('Pharmacy', 'Medicine', 30), rate('Shopping', 'Fashion', 799), rate('Shopping', 'Fashion', 8999), rate('Shopping', 'Electronics', 5000), rate('Stay', 'Rooms', 7500), rate('Stay', 'Villas', 7501)], [0, 0.05, 0.05, 0.05, 0.05, 0.18, 0.18, 0.05, 0.18]);
  const user = await person();
  await Offer.create({ code: 'HALFTAX', text: 'Half off groceries', percent: 50, maxOff: 100_000 });
  const [veg, dairy] = [await product('Grocery', { category: 'Vegetables' }), await product('Grocery', { category: 'Dairy' })];
  const { body } = await user.post('/api/orders/quote', { items: [line(veg._id, 2), line(dairy._id, 4)], code: 'HALFTAX' });
  assert.equal(body.taxPrice, Math.round(dairy.price * 4 * (1 - body.discount / body.itemsPrice) * 0.05));
});

test('a weekly order stops and asks when prices jump', async () => {
  const user = await person();
  const milk = await product('Grocery', { category: 'Dairy' });
  const { body: order } = await user.post('/api/orders', orderBody([line(milk._id, 2), line((await product('Grocery', { category: 'Vegetables' }))._id)]));
  await user.post(`/api/orders/${order._id}/items/1/cancel`);
  const [repeat] = (await user.post('/api/repeats', { order: order._id })).body;
  assert.equal(repeat.items.length, 1, 'not what was cancelled');
  const due = () => RepeatOrder.updateOne({ _id: repeat._id }, { nextOn: day(0) });
  await due();
  await Product.updateOne({ _id: milk._id }, { price: milk.price * 2 });
  assert.equal(await runRepeats(), 0);
  assert.match((await user.get('/api/notices')).body.notices[0].text, /much more than before/);
  await Product.updateOne({ _id: milk._id }, { price: milk.price });
  await due();
  assert.equal(await runRepeats(), 1);
});

test('one item can be cancelled or sent back, and the money follows', async () => {
  const [user, admin] = [await person('user', { points: 0 }), await person('admin')];
  const [a, b] = await Product.find({ serviceType: 'Shopping', choices: null, price: { $gte: 1500 } }).limit(2).lean();
  const place = async () => (await user.post('/api/orders', orderBody([line(a._id), line(b._id, 2)]))).body;
  const stock = async (id) => (await Product.findById(id).lean()).stock;
  const first = await place();
  const [la, lb] = first.orderItems;
  const { body: less } = await user.post(`/api/orders/${first._id}/items/1/cancel`);
  assert.deepEqual([less.itemsPrice, less.taxPrice, less.totalPrice, less.orderItems[1].gone], [la.price, la.tax, first.totalPrice - lb.price * 2 - lb.tax, 'cancelled']);
  assert.equal(await stock(b._id), b.stock);
  assert.equal((await user.post(`/api/orders/${first._id}/items/1/cancel`)).status, 409);
  assert.equal((await user.post(`/api/orders/${first._id}/items/0/cancel`)).body.status, 'Cancelled', 'the last one takes the order with it');
  assert.deepEqual([await stock(a._id), await stock(b._id)], [a.stock, b.stock], 'nothing comes back twice');

  const second = await place();
  await move(admin, second._id);
  assert.equal((await user.post(`/api/orders/${second._id}/return`, { reason: 'Wrong one', items: [7] })).status, 400);
  await user.post(`/api/orders/${second._id}/return`, { reason: 'Wrong one', items: [0] });
  const back = (await admin.patch(`/api/orders/${second._id}/return`, { accept: true })).body;
  assert.deepEqual([back.status, back.orderItems[0].gone, back.refunded], ['Delivered', 'returned', la.price + la.tax]);
  assert.equal(await stock(a._id), a.stock);
  assert.equal((await user.get('/api/auth/me')).body.user.points, Math.floor((lb.price * 2) / 50), 'only the kept item earns points');
  assert.equal((await user.post(`/api/products/${a._id}/reviews`, { rating: 1, comment: 'Sent it back.' })).status, 403);
});

test('family can follow a shared trip, and see nothing private', async () => {
  const [rider, captain, stranger] = [await person('user', { phone: '9800011122' }), await person('captain'), await person()];
  await captain.put('/api/captain/duty', { onDuty: true });
  const trip = { service: String((await product('Ride'))._id), pickup: { address: 'Bandra station', lat: 19.0544, lng: 72.8406 }, drop: { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 } };
  const { body: ride } = await rider.post('/api/bookings/ride', trip);
  assert.equal((await rider.post(`/api/bookings/${ride._id}/share`)).status, 409);
  await captain.post(`/api/captain/jobs/${ride._id}/accept`);
  assert.equal((await stranger.post(`/api/bookings/${ride._id}/share`)).status, 409);
  const { code } = (await rider.post(`/api/bookings/${ride._id}/share`)).body;
  assert.equal((await rider.post(`/api/bookings/${ride._id}/share`)).body.code, code, 'one link for each trip');
  const seen = await request(app).get(`/api/bookings/trip/${code}`);
  assert.equal(seen.status, 200);
  assert.deepEqual([seen.body.drop.address, JSON.stringify(seen.body).includes(ride.pin), JSON.stringify(seen.body).includes('9800011122')], ['Airport, Terminal 2', false, false]);
  await Booking.updateOne({ _id: ride._id }, { status: 'Completed' });
  assert.equal((await request(app).get(`/api/bookings/trip/${code}`)).status, 404);
});

test('directions to a stay are only for its guests', async () => {
  const [host, guest] = [await person('seller'), await person()];
  const place = await list(host, { serviceType: 'Stay', category: 'Rooms', place: 'Alibaug', maxGuests: 2, rules: 'No loud music after 10 pm.', checkInHour: 14, directions: 'The key is under the blue pot.' });
  const open = (await request(app).get(`/api/products/${place._id}`)).body;
  assert.deepEqual([open.rules, open.checkInHour, 'directions' in open], ['No loud music after 10 pm.', 14, false]);
  await guest.post('/api/bookings/stay', { service: place._id, checkIn: day(4), checkOut: day(5), guests: 1 });
  assert.equal((await guest.get('/api/bookings')).body[0].arrival.directions, 'The key is under the blue pot.');
});

test('dishes say what can set off an allergy, medicines say what to know, and weights have prices', async () => {
  const [pasta, tablets, apples] = await Promise.all(['Pesto farfalle', 'Paracetamol 500 mg, 15 tablets', 'Red apples, 1 kg'].map((name) => Product.findOne({ name }).lean()));
  assert.deepEqual(pasta.allergens, ['Gluten', 'Milk', 'Nuts']);
  assert.match(tablets.safety.notes[0], /contains paracetamol/);
  const user = await person();
  const cost = async (choice) => (await user.post('/api/orders/quote', { items: [line(apples._id, 1, choice)] })).body.itemsPrice;
  const [kilo, half, quarter] = [await cost('1 kg'), await cost('500 g'), await cost('250 g')];
  assert.ok(kilo > half && half > quarter && half * 2 > kilo * 0.98 && quarter > 0);
});

test('people keep places for rides', async () => {
  const user = await person();
  const home = { name: 'Home', address: '12 Hill Road, Bandra', lat: 19.05, lng: 72.83 };
  for (let i = 0; i < 6; i += 1) assert.equal((await user.post('/api/auth/places', home)).status, 201);
  assert.equal((await user.post('/api/auth/places', home)).status, 409);
  const [{ _id }] = (await user.get('/api/auth/me')).body.user.places;
  assert.equal((await user.del(`/api/auth/places/${_id}`)).body.user.places.length, 5);
});
