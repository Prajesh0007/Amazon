const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody, ADDRESS, PASSWORD } = require('./helpers');
const Business = require('../models/Business');
const Captain = require('../models/Captain');
const Order = require('../models/Order');
const Product = require('../models/Product');

before(start);
after(stop);

const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const line = (id, qty = 1) => ({ product: String(id), qty });
const PHOTO = 'https://images.example.com/a.jpg';
const PLACE = { name: 'Anna Tiffin Room', description: 'Idli and dosa on banana leaves since 1972.', tags: ['South Indian'], photo: PHOTO, address: '4 Station Road, Matunga', at: { lat: 19.0274, lng: 72.8571 }, opens: 0, closes: 24, avgCostForTwo: 300, minutes: 25, seats: 10 };
const DISH = { name: 'Ghee roast dosa', description: 'Crisp, with three chutneys.', price: 120, category: 'Indian', serviceType: 'Food', images: [PHOTO], stock: 40, isVeg: true };
const see = (id) => request(app).get(`/api/products/restaurants/${id}`);
const approve = async (admin, id, yes = true) => {
  const { updatedAt } = (await admin.get('/api/admin/restaurants')).body.find((row) => row._id === id);
  return admin.patch(`/api/admin/restaurants/${id}`, { approve: yes, seen: updatedAt });
};
/** A restaurant that customers can see, with one dish on its menu. */
const openOne = async (name) => {
  const [owner, admin] = [await person('seller'), await person('admin')];
  const { body: place } = await owner.put('/api/seller/restaurant', { ...PLACE, name });
  const { body: dish } = await owner.post('/api/seller/products', DISH);
  await approveListings();
  await approve(admin, place._id);
  return { owner, admin, place, dish };
};

test('a seller opens a restaurant, puts dishes on its menu, and customers order from it', async () => {
  const [owner, buyer, admin] = [await person('seller'), await person(), await person('admin')];
  assert.equal((await buyer.put('/api/seller/restaurant', PLACE)).status, 403);
  const early = (await owner.post('/api/seller/products', { ...DISH, name: 'Filter coffee' })).body;
  const { body: place } = await owner.put('/api/seller/restaurant', PLACE);
  const { body: dish } = await owner.post('/api/seller/products', DISH);
  assert.equal(dish.business, place._id);
  assert.equal(String((await Product.findById(early._id).lean()).business), place._id, 'dishes from before join the menu');
  await approveListings();
  assert.equal((await see(place._id)).status, 404, 'not before an admin has looked');
  assert.equal((await buyer.post('/api/orders', orderBody([line(dish._id)]))).status, 409);
  assert.equal((await buyer.patch(`/api/admin/restaurants/${place._id}`, { approve: true, seen: place.updatedAt })).status, 403);
  assert.equal((await approve(admin, place._id)).status, 200);
  const { body: shown } = await see(place._id);
  assert.deepEqual([shown.name, shown.dishes.map((one) => [one.name, one.price]).sort(), 'owner' in shown], ['Anna Tiffin Room', [['Filter coffee', 120], ['Ghee roast dosa', 120]], false]);
  assert.ok((await request(app).get('/api/products/businesses?businessType=Restaurant')).body.some((one) => one._id === place._id));
  const { seller } = (await request(app).get(`/api/products/${dish._id}`)).body;
  assert.deepEqual([seller.name, seller.restaurant], ['Anna Tiffin Room', place._id]);
  const { body: order } = await buyer.post('/api/orders', orderBody([line(dish._id, 2)]));
  assert.equal(order.itemsPrice, 240);
  assert.ok(Date.parse(order.eta) - Date.now() < 30 * 60_000, 'as fast as the restaurant says, not in days');
  assert.equal((await owner.get('/api/seller/orders')).body[0]._id, order._id);
  await admin.patch(`/api/orders/${order._id}/status`, { status: 'Packed' });
  await admin.patch(`/api/orders/${order._id}/status`, { status: 'Out for delivery' });
  await admin.patch(`/api/orders/${order._id}/status`, { status: 'Delivered' });
  await buyer.post(`/api/products/${dish._id}/reviews`, { rating: 4, comment: 'Crisp to the last bite.' });
  const { rating, numReviews } = (await see(place._id)).body;
  assert.deepEqual([rating, numReviews], [4, 1]);
});

test('an owner changes only their own restaurant, once, and a new face is checked again', async () => {
  const { owner, admin, place } = await openOne('Second Tiffin');
  const other = await person('seller');
  assert.equal((await other.put('/api/seller/restaurant', { ...PLACE, name: 'second TIFFIN' })).status, 409, 'nobody can pass for it');
  assert.equal((await other.put('/api/seller/restaurant', { ...PLACE, name: 'Dockyard Kitchen' })).status, 409);
  await owner.put('/api/seller/restaurant', { ...PLACE, name: 'Second Tiffin', avgCostForTwo: 450, closes: 22 });
  await owner.put('/api/seller/restaurant', { ...PLACE, name: 'Second Tiffin', avgCostForTwo: 450, closes: 22, minutes: 40 });
  assert.equal((await see(place._id)).body.dishes[0].timeToDeliver, '40 mins');
  assert.deepEqual([(await see(place._id)).body.avgCostForTwo, await Business.countDocuments({ owner: owner.id })], [450, 1]);
  const { body: changed } = await owner.put('/api/seller/restaurant', { ...PLACE, name: 'Second Tiffin', description: 'Now something else entirely.' });
  assert.equal(changed.review, 'waiting');
  assert.equal((await see(place._id)).status, 404);
  assert.equal((await admin.patch(`/api/admin/restaurants/${place._id}`, { approve: true, seen: place.updatedAt })).status, 409, 'not the one the admin looked at');
  await approve(admin, place._id, false);
  assert.equal((await owner.get('/api/seller/restaurant')).body.review, 'declined');
  assert.equal((await owner.put('/api/seller/restaurant', { ...PLACE, opens: 12, closes: 9 })).status, 400);
  const both = await Promise.all([1, 2].map(() => other.put('/api/seller/restaurant', { ...PLACE, name: 'Quick Fingers' })));
  assert.ok(both.some((answer) => answer.status === 200));
  assert.equal(await Business.countDocuments({ owner: other.id }), 1);
});

test('no orders while the owner is away or suspended, and guests keep their tables', async () => {
  const { owner, admin, place, dish } = await openOne('Third Tiffin');
  const buyer = await person();
  const order = () => buyer.post('/api/orders', orderBody([line(dish._id)]));
  await owner.put('/api/seller/restaurant', { ...PLACE, name: 'Third Tiffin', closed: true });
  assert.match((await order()).body.message, /not taking orders/);
  await owner.put('/api/seller/restaurant', { ...PLACE, name: 'Third Tiffin' });
  await admin.patch(`/api/admin/users/${owner.id}`, { status: 'suspended' });
  assert.equal((await see(place._id)).status, 404);
  await admin.patch(`/api/admin/users/${owner.id}`, { status: 'active' });
  assert.equal((await see(place._id)).status, 200);
  const again = await request(app).post('/api/auth/login').send({ email: owner.email, password: PASSWORD });
  const as = (method, url, body) => request(app)[method](url).set('Authorization', `Bearer ${again.body.accessToken}`).send(body);
  const at = (await request(app).get(`/api/tables?kitchen=${place._id}&day=${day(1)}`)).body[2].at;
  assert.equal((await buyer.post('/api/tables', { kitchen: place._id, at, guests: 2, phone: '9820011223' })).status, 201);
  assert.equal((await as('get', '/api/seller/tables')).body[0].guests, 2);
  assert.equal((await buyer.get('/api/seller/tables')).status, 403);
  assert.match((await as('post', '/api/auth/delete', { password: PASSWORD })).body.message, /tables/);
});

test('a customer follows the driver of any order, and nobody else can', async () => {
  const [buyer, stranger, admin] = [await person(), await person(), await person('admin')];
  const door = { lat: 19.06, lng: 72.83 };
  for (const serviceType of ['Pharmacy', 'Shopping', 'Grocery']) {
    const { body: order } = await buyer.post('/api/orders', orderBody([line((await product(serviceType))._id)], { shippingAddress: { ...ADDRESS, at: door } }));
    const url = `/api/orders/${order._id}`;
    const move = (at) => admin.put(`${url}/location`, at);
    assert.equal((await move({ lat: 19.02, lng: 72.84 })).status, 204, 'on the way to collect it');
    const { from, shippingAddress } = (await buyer.get(url)).body;
    assert.deepEqual([shippingAddress.at, typeof from.lat], [door, 'number'], serviceType);
    await admin.patch(`${url}/status`, { status: 'Packed' });
    await admin.patch(`${url}/status`, { status: 'Out for delivery' });
    assert.equal((await move({ lat: 19.03, lng: 72.84 })).status, 204);
    assert.equal((await move({ lat: 95, lng: 72.84 })).status, 400);
    assert.equal((await stranger.put(`${url}/location`, door)).status, 404);
    assert.equal((await buyer.get(url)).body.driverAt.lat, 19.03);
    assert.equal((await stranger.get(url)).status, 404);
    await admin.patch(`${url}/status`, { status: 'Delivered' });
    const after = (await buyer.get(url)).body;
    assert.deepEqual([after.driverAt, after.from], [undefined, undefined], 'nothing is kept once it has arrived');
    assert.equal((await move(door)).status, 404);
  }
});

test('a seller who brings an order shares where they are, but only for their own', async () => {
  const { owner, dish } = await openOne('Fourth Tiffin');
  const [buyer, rival] = [await person(), await person('seller')];
  const { body: order } = await buyer.post('/api/orders', orderBody([line(dish._id)]));
  for (const status of ['Packed', 'Out for delivery']) await owner.patch(`/api/orders/${order._id}/status`, { status });
  const at = { lat: 19.03, lng: 72.84 };
  assert.equal((await rival.put(`/api/orders/${order._id}/location`, at)).status, 404);
  assert.equal((await owner.put(`/api/orders/${order._id}/location`, at)).status, 204);
  assert.equal((await Order.findById(order._id).lean()).driverAt.lng, 72.84);
});

test('a home visit has a door on the map, seen only by whoever takes it, and then their way there', async () => {
  const [user, worker] = [await person(), await person('captain')];
  await worker.put('/api/captain/duty', { onDuty: true });
  const at = { lat: 19.05, lng: 72.83 };
  const { body: visit } = await user.post('/api/bookings/home-service', { service: String((await product('HomeService'))._id), scheduledFor: `${day(3)}T06:30:00Z`, address: '4 Carter Road, Bandra', at });
  const job = `/api/captain/jobs/${visit._id}`;
  assert.equal('at' in (await worker.get('/api/captain/jobs')).body.open.find((open) => open._id === visit._id), false);
  assert.deepEqual((await worker.post(`${job}/accept`)).body.at, at);
  await worker.post(`${job}/advance`);
  await worker.put(`${job}/location`, { lat: 19.04, lng: 72.84 });
  const mine = (await user.get('/api/bookings')).body[0];
  assert.deepEqual([mine.at, mine.captainAt.lat], [at, 19.04]);
});

test('waiting captains are shown roughly, without a name', async () => {
  const captain = await person('captain');
  await Captain.updateOne({ user: captain.id }, { onDuty: true, place: { lat: 19.054321, lng: 72.841234, at: new Date() } });
  const near = async (lat) => (await request(app).get(`/api/bookings/captains?lat=${lat}&lng=72.84`)).body;
  assert.deepEqual(await near(19.05), [{ lat: 19.054, lng: 72.842 }]);
  assert.deepEqual(await near(18.5), []);
  await Captain.updateOne({ user: captain.id }, { 'place.at': new Date(Date.now() - 16 * 60_000) });
  assert.deepEqual(await near(19.05), [], 'nor where they were a while ago');
});
