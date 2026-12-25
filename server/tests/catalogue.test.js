const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop } = require('./helpers');
const { PRODUCTS } = require('../data/catalog');
const { parseQuery } = require('../services/shopbot');
const Product = require('../models/Product');
const seed = require('../seed');

before(start);
after(stop);

const get = (url) => request(app).get(url);

test('sample catalogue is well formed', () => {
  assert.equal(new Set(PRODUCTS.map((p) => p._id)).size, PRODUCTS.length, 'ids are unique');
  for (const type of Product.SERVICE_TYPES) assert.ok(PRODUCTS.filter((p) => p.serviceType === type).length >= 6, type);
  PRODUCTS.forEach((p) => {
    assert.ok(p.price > 0 && p.stock > 0, p.name);
    p.images.forEach((url) => assert.match(url, /^https:\/\/images\.unsplash\.com\/photo-\d+-[0-9a-f]{12}\?/, p.name));
  });
});

test('seeding twice changes nothing and keeps real stock', async () => {
  const count = await Product.countDocuments();
  await Product.updateOne({ _id: PRODUCTS[0]._id }, { stock: 1 });
  const result = await seed();
  assert.equal(result.productsAdded, 0);
  assert.equal(await Product.countDocuments(), count);
  assert.equal((await Product.findById(PRODUCTS[0]._id)).stock, 1);
});

test('filters, sorting and paging work together', async () => {
  const veg = (await get('/api/products?serviceType=Food&veg=1&sort=price-low&limit=48')).body;
  assert.ok(veg.products.length > 5);
  assert.ok(veg.products.every((p) => p.isVeg && p.serviceType === 'Food'));
  assert.deepEqual(veg.products.map((p) => p.price), veg.products.map((p) => p.price).toSorted((a, b) => a - b));

  const one = (await get('/api/products?limit=10&page=1&sort=price-low')).body;
  const two = (await get('/api/products?limit=10&page=2&sort=price-low')).body;
  assert.equal(one.products.filter((p) => two.products.some((q) => q._id === p._id)).length, 0, 'pages do not overlap');

  const stays = (await get('/api/products?serviceType=Stay&guests=6&ac=1&maxPrice=20000')).body.products;
  assert.ok(stays.length && stays.every((p) => p.maxGuests >= 6 && p.hasAC && p.price <= 20000));
});

test('hostile search text is treated as text', async () => {
  for (const keyword of ['[', '(a+)+$', '.*', '$where', "'; DROP TABLE", '%00', '\\']) {
    const res = await get(`/api/products?keyword=${encodeURIComponent(keyword)}`);
    assert.equal(res.status, 200, keyword);
    if (keyword === '.*') assert.equal(res.body.total, 0, 'a pattern does not match everything');
  }
  assert.equal((await get('/api/products?maxPrice[$gt]=0')).status, 200);
  assert.equal((await get('/api/products?limit=100000')).status, 400);
  assert.equal((await get('/api/products?page=-1')).status, 400);
  assert.equal((await get('/api/products?serviceType=Weapons')).status, 400);
});

test('bad ids give a clear error, not a crash', async () => {
  assert.equal((await get('/api/products/not-an-id')).status, 400);
  assert.equal((await get(`/api/products/${'a'.repeat(24)}`)).status, 404);
  assert.equal((await get('/api/nothing-here')).status, 404);
  const broken = await request(app).post('/api/ai/chat').set('Content-Type', 'application/json').send('{"message":');
  assert.equal(broken.status, 400);
  const huge = await request(app).post('/api/ai/chat').send({ message: 'x'.repeat(80_000) });
  assert.equal(huge.status, 413);
});

test('responses carry security headers and do not name the framework', async () => {
  const res = await get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.match(res.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.body.database, 'connected');
});

test('facets list only categories that exist', async () => {
  const { categories } = (await get('/api/products/facets?serviceType=Grocery')).body;
  for (const { name, count } of categories) {
    assert.equal((await get(`/api/products?serviceType=Grocery&category=${encodeURIComponent(name)}`)).body.total, count, name);
  }
});

test('sentences become filters', () => {
  assert.deepEqual(parseQuery('veg food under ₹300'), { maxPrice: 300, veg: true, serviceType: 'Food' });
  assert.equal(parseQuery('laptop under 60k').maxPrice, 60000);
  assert.equal(parseQuery('laptop under 60k').keyword, 'laptop');
  assert.equal(parseQuery('headphones below 8,000').maxPrice, 8000);
  assert.equal(parseQuery('villa over 10000').minPrice, 10000);
  assert.equal(parseQuery('non-veg pizza').veg, undefined);
});

test('ShopBot answers with real products and useful links', async () => {
  const ask = async (message) => (await request(app).post('/api/ai/chat').send({ message })).body;
  const dinner = await ask('veg dinner under 300');
  assert.match(dinner.reply, /Matunga Mess/, 'food is answered with restaurants');
  assert.match(dinner.link.to, /^\/food-hub\?veg=1&max=300/);
  assert.equal((await ask('where is my order?')).link.to, '/orders');
  assert.equal((await ask('book a cab')).link.to, '/ride-hub');
  assert.equal((await ask('zxqv blorp')).products.length, 0);
  assert.ok((await ask('Help me find a gift under ₹2,000')).products.every((p) => p.price <= 2000));
});

test('two products can be compared', async () => {
  const [a, b] = PRODUCTS;
  const { rows } = (await get(`/api/products/compare?a=${a._id}&b=${b._id}`)).body;
  assert.equal(rows[0].feature, 'Price');
  assert.equal(rows[0].better, a.price < b.price ? 'a' : 'b');
});

test('AI writing says it is not set up instead of failing oddly', async () => {
  assert.equal((await request(app).post('/api/ai/generate-desc').send({ name: 'Mug' })).status, 401);
});
