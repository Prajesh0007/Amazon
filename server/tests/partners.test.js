const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, orderBody, ADDRESS } = require('./helpers');
const Business = require('../models/Business');
const Captain = require('../models/Captain');
const Order = require('../models/Order');
const Paper = require('../models/Paper');
const Product = require('../models/Product');
const RoleApplication = require('../models/RoleApplication');
const User = require('../models/User');
const { profit } = require('../services/profit');

before(start);
after(stop);

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PAPERS = { pan: 'abcpe1234f', licence: 'MH02 20190012345', licenceUntil: '2039-01-01', rc: 'MH 02 AB 1234' };
const add = (who, kind) => who.put(`/api/applications/papers/${kind}`).set('content-type', 'image/png').send(PNG);
const apply = (who, papers = {}, skills = ['Food delivery']) => who.post('/api/applications', { role: 'captain', businessName: 'Asha', skills, papers: { ...PAPERS, ...papers } });
const partner = async (skills, place) => { const one = await person('captain'); await Captain.updateOne({ user: one.id }, { $set: { skills, onDuty: true, ...(place && { place: { ...place, at: new Date() } }) } }); return one; };
const line = (item) => [{ product: String(item._id), qty: 1 }];

test('nobody becomes a partner without real-looking papers, and they are not kept', async () => {
  const [asha, copy, admin] = [await person(), await person(), await person('admin')];
  for (const kind of ['pan', 'selfie', 'licence']) assert.equal((await add(asha, kind)).status, 204);
  assert.equal((await apply(asha)).status, 400, 'the RC is missing');
  await add(asha, 'rc');
  for (const wrong of [{ pan: 'ABCDE1234F' }, { licence: '12345' }, { rc: 'HELLO' }, { licenceUntil: '2020-01-01' }]) assert.equal((await apply(asha, wrong)).status, 400, JSON.stringify(wrong));
  assert.equal((await apply(asha)).status, 201);
  assert.equal((await add(asha, 'pan')).status, 409, 'not while it is being checked');
  for (const kind of ['pan', 'selfie', 'licence', 'rc']) await add(copy, kind);
  assert.equal((await apply(copy)).status, 409, 'the same PAN');

  const [waiting] = (await admin.get('/api/admin/applications')).body;
  assert.deepEqual([waiting.papers.pan, waiting.papers.rc, waiting.photos.length], ['ABCPE1234F', 'MH02AB1234', 4]);
  assert.equal('panPrint' in waiting, false);
  assert.equal((await admin.get(`/api/admin/papers/${waiting.photos[0]._id}`)).status, 200);
  assert.equal((await asha.get(`/api/admin/papers/${waiting.photos[0]._id}`)).status, 403);
  assert.equal((await admin.post(`/api/admin/applications/${waiting._id}/decision`, { approve: true })).status, 200);
  assert.equal(await Paper.countDocuments({ user: asha.id }), 0);
  assert.equal((await RoleApplication.findById(waiting._id)).papers.pan, 'ending 234F');
  assert.equal((await User.findById(asha.id)).role, 'captain');
});

test('a home help professional shows a trade certificate instead of a licence, and delivers nothing', async () => {
  const [ravi, admin] = [await person(), await person('admin')];
  for (const kind of ['pan', 'selfie']) await add(ravi, kind);
  const as = (skills) => ravi.post('/api/applications', { role: 'captain', businessName: 'Ravi', skills, papers: { pan: 'ZZZPZ9999Z', licence: PAPERS.licence, licenceUntil: PAPERS.licenceUntil, rc: PAPERS.rc } });
  assert.match((await as(['Plumbing'])).body.message, /trade certificate/);
  await add(ravi, 'certificate');
  assert.match((await as(['Plumbing', 'Food delivery'])).body.message, /separate/);
  const rider = await partner(['Food delivery']);
  assert.equal((await admin.put(`/api/admin/captains/${rider.id}/skills`, { skills: ['Food delivery', 'Electrical'] })).status, 400);
  assert.equal((await ravi.post('/api/applications', { role: 'captain', businessName: 'Ravi', skills: ['Plumbing'], papers: { pan: 'ZZZPZ9999Z' } })).status, 201);
});

test('an admin can still give a job to someone', async () => {
  const [pill, tap] = [await product('Pharmacy'), await product('HomeService')];
  const [courier, plumber, admin, buyer] = [await partner(['Medicine delivery']), await partner([tap.category]), await person('admin'), await person()];
  const { body: pills } = await buyer.post('/api/orders', orderBody(line(pill)));
  const visitDay = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const { body: visit } = await buyer.post('/api/bookings/home-service', { service: String(tap._id), scheduledFor: `${visitDay}T06:30:00Z`, address: '4 Carter Road, Bandra' });
  assert.equal((await admin.post(`/api/admin/orders/${pills._id}/assign`, { partner: plumber.id })).status, 409, 'not their kind of work');
  assert.equal((await courier.post(`/api/admin/orders/${pills._id}/assign`, { partner: courier.id })).status, 403);
  assert.equal((await admin.post(`/api/admin/orders/${pills._id}/assign`, { partner: courier.id })).status, 204);
  assert.equal((await admin.post(`/api/admin/bookings/${visit._id}/assign`, { partner: plumber.id })).status, 204);
  assert.equal((await courier.get('/api/deliveries')).body.mine[0]._id, pills._id);
  assert.equal((await plumber.get('/api/captain/jobs')).body.mine[0]._id, visit._id);
});

test('a restaurant gets its own sign-in, accepts, packs, and the customer follows it', async () => {
  const shop = await Business.findOne({ businessType: 'Restaurant', owner: null }).lean();
  const dish = await product('Food', { business: shop._id });
  const [cook, admin, buyer, rider] = [await person(), await person('admin'), await person(), await partner(['Food delivery'])];
  assert.equal((await admin.put(`/api/admin/kitchens/${shop._id}/owner`, { email: cook.email })).status, 204);
  assert.equal((await User.findById(cook.id)).role, 'seller');
  assert.equal((await admin.put(`/api/admin/kitchens/${shop._id}/owner`, { email: buyer.email })).status, 409, 'it is taken');
  const desk = await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.9.9').send({ email: cook.email, password: 'correct-horse-battery' });
  const asCook = (path, body) => request(app).post(path).set('Authorization', `Bearer ${desk.body.accessToken}`).send(body);
  const slot = (await request(app).get('/api/orders/slots')).body.at(-1).start;
  assert.equal((await buyer.post('/api/orders', orderBody(line(dish), { slot }))).status, 409, 'food does not wait until tomorrow');
  const at = { lat: shop.location.coordinates.lat + 0.02, lng: shop.location.coordinates.lng };
  const { body: order } = await buyer.post('/api/orders', orderBody(line(dish), { shippingAddress: { ...ADDRESS, at } }));
  assert.equal((await buyer.post(`/api/orders/${order._id}/accept`, { minutes: 20 })).status, 404);
  const accepted = await asCook(`/api/orders/${order._id}/accept`, { minutes: 20 });
  assert.equal(accepted.status, 200, accepted.text);
  assert.ok(Date.parse(accepted.body.eta) > Date.now() + 24 * 60_000);
  assert.equal((await asCook(`/api/orders/${order._id}/accept`, { minutes: 20 })).status, 409, 'once');
  await rider.post(`/api/deliveries/${order._id}/accept`);
  assert.equal((await rider.put(`/api/orders/${order._id}/location`, at)).status, 204, 'already on the way to the restaurant');
  const seen = (await buyer.get(`/api/orders/${order._id}`)).body;
  assert.ok(seen.acceptedAt && seen.driverAt.lat && seen.bringer.name && seen.from.lat);
});

test('offers work on rides, and the captain loses nothing', async () => {
  const [rider, captain, ride] = [await person(), await partner(['Ride']), await product('Ride', { price: { $gte: 80 } })];
  const trip = { service: String(ride._id), pickup: { address: 'Bandra', lat: 19.0596, lng: 72.8295 }, drop: { address: 'Airport', lat: 19.0896, lng: 72.8656 } };
  const book = (code) => rider.post('/api/bookings/ride', { ...trip, code });
  assert.equal((await book('FRESH10')).status, 409, 'for groceries');
  const { body } = await book('ride15');
  assert.ok(body.discount > 0);
  const [job] = (await captain.get('/api/captain/jobs')).body.open;
  assert.equal(job.payout, Math.round((body.totalPrice + body.discount) * 0.8));
  await rider.post(`/api/bookings/${body._id}/cancel`);
  assert.equal((await book('RIDE15')).status, 201, 'cancelling frees the code');
  assert.deepEqual([...new Set((await request(app).get('/api/offers')).body.map((offer) => offer.serviceType))].length, 7);
});

test('profit is what is left after goods, partners and gifts', async () => {
  const [buyer, admin, item] = [await person(), await person('admin'), await product('Shopping', { price: { $lt: 900 } })];
  await admin.patch(`/api/admin/items/${item._id}`, { cost: 10 });
  assert.equal('cost' in (await request(app).get(`/api/products/${item._id}`)).body, false, 'customers do not see it');
  const start_ = await profit();
  const { body: order } = await buyer.post('/api/orders', orderBody(line(item), { tip: 20 }));
  for (const status of ['Packed', 'Out for delivery', 'Delivered']) await admin.patch(`/api/orders/${order._id}/status`, { status });
  const end = await profit();
  assert.equal(end.profit - start_.profit, order.itemsPrice - 10 + order.shippingPrice);
  assert.equal(end.withoutCost, start_.withoutCost);
  assert.equal((await admin.get('/api/admin/stats')).body.profit, end.profit);
  assert.equal(await Product.countDocuments({ cost: 10 }), 1);
});
