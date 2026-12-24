const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, orderBody } = require('./helpers');
const AuditLog = require('../models/AuditLog');

before(start);
after(stop);

const LISTING = { name: 'Hand-thrown mug', description: 'A stoneware mug, glazed in blue.', price: 450, category: 'Home', images: ['https://images.example.com/mug.jpg'], stock: 5 };

test('every protected route checks both sign-in and role', async () => {
  const people = { user: await person(), seller: await person('seller'), captain: await person('captain'), pharmacist: await person('pharmacist'), admin: await person('admin') };
  const routes = [
    ['get', '/api/admin/listings', ['admin']],
    ['get', '/api/admin/payouts', ['admin']],
    ['get', '/api/seller/payouts', ['seller']],
    ['get', '/api/captain/payouts', ['captain']],
    ['get', '/api/prescriptions/waiting', ['pharmacist', 'admin']],
    ['get', '/api/prescriptions/medicines', ['pharmacist', 'admin']],
    ['get', '/api/orders', ['admin']],
    ['get', '/api/admin/stats', ['admin']],
    ['get', '/api/admin/users', ['admin']],
    ['get', '/api/admin/applications', ['admin']],
    ['get', '/api/admin/audit', ['admin']],
    ['get', '/api/seller/products', ['seller']],
    ['get', '/api/seller/orders', ['seller']],
    ['get', '/api/seller/summary', ['seller']],
    ['get', '/api/captain/jobs', ['captain']],
    ['get', '/api/captain/summary', ['captain']],
    ['get', '/api/orders/myorders', ['user', 'seller', 'captain', 'pharmacist', 'admin']],
    ['get', '/api/bookings', ['user', 'seller', 'captain', 'pharmacist', 'admin']],
    ['get', '/api/cart', ['user', 'seller', 'captain', 'pharmacist', 'admin']],
  ];
  for (const [method, url, allowed] of routes) {
    assert.equal((await request(app)[method](url)).status, 401, `${url} without sign-in`);
    for (const [role, who] of Object.entries(people)) {
      assert.equal((await who[method](url)).status, allowed.includes(role) ? 200 : 403, `${url} as ${role}`);
    }
  }
});

test('nobody can make themselves a seller; an admin decides', async () => {
  const [applicant, admin] = [await person(), await person('admin')];
  assert.equal((await applicant.put('/api/seller/register')).status, 403, 'the old shortcut is gone');
  assert.equal((await applicant.post('/api/applications', { role: 'admin', businessName: 'Nice try' })).status, 400);
  assert.equal((await applicant.post('/api/applications', { role: 'seller', businessName: 'Mug Shop' })).status, 201);
  assert.equal((await applicant.post('/api/applications', { role: 'captain', businessName: 'Again', skills: ['Ride'] })).status, 409);

  const [application] = (await admin.get('/api/admin/applications')).body;
  assert.equal((await applicant.post(`/api/admin/applications/${application._id}/decision`, { approve: true })).status, 403);
  assert.equal((await admin.post(`/api/admin/applications/${application._id}/decision`, { approve: true })).status, 200);
  assert.equal((await admin.post(`/api/admin/applications/${application._id}/decision`, { approve: false })).status, 409);
  assert.equal((await applicant.get('/api/seller/products')).status, 200, 'the new role works at once');
  assert.ok(await AuditLog.exists({ action: 'application.approved' }));
});

test('sellers manage their own listings only', async () => {
  const [a, b] = [await person('seller'), await person('seller')];
  const created = await a.post('/api/seller/products', { ...LISTING, rating: 5, numReviews: 999, isBestSeller: true, seller: { id: b.id } });
  await approveListings();
  assert.equal(created.status, 201);
  assert.equal(created.body.rating, 0, 'a seller cannot invent a rating');
  assert.equal(created.body.isBestSeller, false);
  assert.equal(created.body.seller, a.id);

  const url = `/api/seller/products/${created.body._id}`;
  assert.equal((await b.put(url, { price: 1 })).status, 404);
  assert.equal((await b.del(url)).status, 404);
  assert.equal((await a.put(url, { stock: 0, price: 500 })).body.stock, 0, 'zero is a real value');
  const dish = await a.post('/api/seller/products', { ...LISTING, serviceType: 'Food', brand: 'Acme' });
  const edited = await a.put(`/api/seller/products/${dish.body._id}`, { price: 300, brand: '' });
  assert.equal(edited.body.serviceType, 'Food', 'a price change does not move the item');
  assert.equal(edited.body.brand, '', 'a brand can be cleared');
  assert.equal((await a.del(url)).status, 204);
  assert.equal((await request(app).get(`/api/products/${created.body._id}`)).status, 404);
});

test('listings with bad prices or unsafe image addresses are refused', async () => {
  const seller = await person('seller');
  const bad = [{ price: -5 }, { price: 'abc' }, { stock: 1.5 }, { images: ['javascript:alert(1)'] }, { images: ['http://insecure.example/a.jpg'] }, { images: [] }, { serviceType: 'Ride' }, { name: '' }];
  for (const change of bad) assert.equal((await seller.post('/api/seller/products', { ...LISTING, ...change })).status, 400, JSON.stringify(change));
});

test('a listing goes on sale only after an admin has looked at it, and again after it changes', async () => {
  const [seller, admin, buyer] = [await person('seller'), await person('admin'), await person()];
  const { body: mug } = await seller.post('/api/seller/products', { ...LISTING, name: 'Checked mug' });
  const seen = async () => (await request(app).get(`/api/products/${mug._id}`)).status;
  const decide = (approve, note) => admin.patch(`/api/admin/listings/${mug._id}`, { approve, note });
  assert.equal(await seen(), 404);
  assert.equal((await buyer.post('/api/orders', orderBody([{ product: mug._id, qty: 1 }]))).status, 409);
  assert.equal((await seller.patch(`/api/admin/listings/${mug._id}`, { approve: true })).status, 403);
  assert.equal((await decide(false, 'Add a clearer photo.')).status, 200);
  assert.deepEqual((await seller.get('/api/seller/products')).body.filter((p) => p._id === mug._id).map((p) => [p.review, p.reviewNote]), [['declined', 'Add a clearer photo.']]);
  await seller.put(`/api/seller/products/${mug._id}`, { description: 'A better photo and description.' });
  assert.equal((await decide(true)).status, 200);
  assert.equal(await seen(), 200);
  await seller.put(`/api/seller/products/${mug._id}`, { price: 500, name: 'Checked mug' });
  assert.equal(await seen(), 200, 'a new price needs no check');
  await seller.put(`/api/seller/products/${mug._id}`, { name: 'Something else' });
  assert.equal(await seen(), 404);
  await seller.del(`/api/seller/products/${mug._id}`);
  assert.equal((await decide(true)).status, 409, 'a removed listing cannot come back');
});

test('sellers upload pictures, and only pictures', async () => {
  const seller = await person('seller');
  const send = (who, body, type = 'image/png') => who.post('/api/photos').set('Content-Type', type).send(body);
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64, 1)]);
  assert.equal((await request(app).post('/api/photos').set('Content-Type', 'image/png').send(png)).status, 401);
  assert.equal((await send(seller, Buffer.from('<svg onload=alert(1)>'), 'image/svg+xml')).status, 400);
  const { body } = await send(seller, png);
  const shown = await request(app).get(body.url);
  assert.deepEqual([shown.headers['content-type'], shown.headers['x-content-type-options'], shown.body.length], ['image/png', 'nosniff', png.length]);
  assert.match(shown.headers['cache-control'], /immutable/);
  assert.equal((await seller.post('/api/seller/products', { ...LISTING, images: [body.url] })).status, 201);
  assert.equal((await seller.post('/api/seller/products', { ...LISTING, images: ['/api/auth/export'] })).status, 400);
});

test('sellers cannot list medicines, and an edit never brings sold stock back', async () => {
  const [seller, buyer] = [await person('seller'), await person()];
  assert.equal((await seller.post('/api/seller/products', { ...LISTING, serviceType: 'Pharmacy' })).status, 400);
  const { body: mug } = await seller.post('/api/seller/products', { ...LISTING, stock: 5 });
  await approveListings();
  const edit = (changes) => seller.put(`/api/seller/products/${mug._id}`, changes);
  assert.equal((await edit({ serviceType: 'Pharmacy' })).status, 400);
  await buyer.post('/api/orders', orderBody([{ product: mug._id, qty: 3 }]));
  assert.equal((await edit({ stock: 6, stockWas: 5 })).status, 409);
  assert.equal((await edit({ description: 'A better description.' })).body.stock, 2);
  assert.equal((await edit({ stock: 9, stockWas: 2 })).body.stock, 9);
});

test('a seller sees their part of an order, and the street address only when they ship all of it', async () => {
  const [seller, buyer] = [await person('seller'), await person()];
  const mug = (await seller.post('/api/seller/products', LISTING)).body;
  await approveListings();
  const other = await product('Shopping');
  await buyer.post('/api/orders', orderBody([{ product: mug._id, qty: 1 }, { product: String(other._id), qty: 1 }]));
  const solo = (await buyer.post('/api/orders', orderBody([{ product: mug._id, qty: 2 }], { gift: { message: 'For Aai' } }))).body;

  const orders = (await seller.get('/api/seller/orders')).body;
  const mixed = orders.find((o) => o._id !== solo._id);
  assert.equal(mixed.items.length, 1);
  assert.equal(mixed.gift, undefined);
  assert.equal(orders.find((o) => o._id === solo._id).gift, 'For Aai', 'the packer is told to wrap it');
  assert.equal(mixed.shipTo.address, undefined);
  assert.equal(mixed.canUpdate, false);
  assert.equal((await seller.patch(`/api/orders/${mixed._id}/status`, { status: 'Packed' })).status, 404);
  assert.equal(orders.find((o) => o._id === solo._id).shipTo.address, '12 Hill Road');
  assert.equal((await seller.patch(`/api/orders/${solo._id}/status`, { status: 'Packed' })).status, 200);
  const { daily, ...summary } = (await seller.get('/api/seller/summary')).body;
  assert.deepEqual(summary, { listings: 1, soldOut: 0, units: 3, revenue: 1350, orders: 2 });
  assert.equal(daily.at(-1).sales, 1350);
});

test('suspending someone locks them out at once', async () => {
  const [user, admin] = [await person(), await person('admin')];
  assert.equal((await user.get('/api/auth/me')).status, 200);
  assert.equal((await admin.patch(`/api/admin/users/${user.id}`, { status: 'suspended' })).status, 200);
  assert.equal((await user.get('/api/auth/me')).status, 401);
  const refreshed = await request(app).post('/api/auth/refresh').set('X-App', 'web').set('Cookie', user.cookie);
  assert.equal(refreshed.body.user, null);
});

test('an admin cannot demote or suspend themselves', async () => {
  const admin = await person('admin');
  assert.equal((await admin.patch(`/api/admin/users/${admin.id}`, { role: 'user' })).status, 400);
  assert.equal((await admin.patch(`/api/admin/users/${admin.id}`, { status: 'suspended' })).status, 400);
});

test('dashboard numbers match the orders behind them', async () => {
  const [admin, buyer] = [await person('admin'), await person()];
  const before_ = (await admin.get('/api/admin/stats')).body;
  const item = await product('Grocery');
  const { body } = await buyer.post('/api/orders', orderBody([{ product: String(item._id), qty: 1 }]));
  const now = (await admin.get('/api/admin/stats')).body;
  assert.equal(now.orders - before_.orders, 1);
  assert.equal(now.revenue - before_.revenue, body.totalPrice);
  assert.equal(now.daily.length, 7);
  assert.equal(now.daily[6].orders - before_.daily[6].orders, body.totalPrice);
});

test('only the seller or an admin can answer a question', async () => {
  const [asker, stranger, admin] = [await person(), await person(), await person('admin')];
  const item = await product('Shopping');
  const { body } = await asker.post(`/api/products/${item._id}/questions`, { question: 'Does it come with a cable?' });
  const url = `/api/products/${item._id}/questions/${body._id}`;
  assert.equal((await stranger.put(url, { answer: 'No idea' })).status, 403);
  assert.equal((await admin.put(url, { answer: 'Yes, USB-C.' })).body.answer, 'Yes, USB-C.');
});
