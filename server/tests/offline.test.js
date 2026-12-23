/** What visitors get when the database is unreachable, which is exactly how the live site was found. */
process.env.NODE_ENV = 'production';
process.env.MONGO_URI = 'mongodb://127.0.0.1:1/none';
process.env.MONGODB_URI = process.env.MONGO_URI; // Comes first, so a real address in .env is never used here.
process.env.JWT_SECRET = 'x'.repeat(40);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const request = require('supertest');
const app = require('../app');

test('the database address is found with or without a prefix, and never guessed in production', () => {
  const found = (vars) => execFileSync(process.execPath, ['-p', "require('./config/env').mongoUri"], { cwd: path.join(__dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: 'production', MONGO_URI: '', MONGODB_URI: '', ...vars } }).toString().trim();
  assert.equal(found({ STORAGE_MONGODB_URI: 'mongodb://prefixed/' }), 'mongodb://prefixed/');
  assert.equal(found({ STORAGE_MONGODB_URI: 'mongodb://prefixed/', MONGODB_URI: 'mongodb://plain/' }), 'mongodb://plain/');
  assert.equal(found({ STORAGE_MONGODB_URI: 'mongodb://prefixed/', MONGO_URI: 'mongodb://old/' }), 'mongodb://prefixed/', 'an old address does not win');
  assert.equal(found({ MONGO_URI: 'mongodb://own/' }), 'mongodb://own/');
  assert.equal(found({}), '');
});

test('the site keeps to its own database, whatever the address says', () => {
  const name = execFileSync(process.execPath, ['-p', "require('./config/env').dbName"], { cwd: path.join(__dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: 'production', MONGO_URI: 'mongodb://old/shopdb' } });
  assert.equal(name.toString().trim(), 'town');
});

test('browsing works from the sample catalogue and says so', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.body.database, 'offline');
  assert.equal(health.body.problem, 'MONGODB_URI: the server did not answer');
  assert.equal(health.body.signIn, false);

  const list = await request(app).get('/api/products?serviceType=Food&veg=1&sort=price-low');
  assert.equal(list.status, 200);
  assert.equal(list.body.demo, true);
  assert.ok(list.body.products.length > 5);

  const one = await request(app).get(`/api/products/${list.body.products[0]._id}`);
  assert.equal(one.body.name, list.body.products[0].name);
  assert.equal((await request(app).get(`/api/products/${one.body._id}/reviews`)).body.total, 0);
  assert.ok((await request(app).get('/api/products/facets?serviceType=Stay')).body.categories.length > 3);
  assert.equal((await request(app).get('/api/products/businesses?businessType=Restaurant')).body.length, 2);
});

test('fares and ShopBot work too', async () => {
  const quote = await request(app).post('/api/bookings/ride-quote').send({ pickup: { address: 'Bandra', lat: 19.0544, lng: 72.8406 }, drop: { address: 'Airport', lat: 19.0974, lng: 72.8745 } });
  assert.equal(quote.body.options.length, 6);
  assert.ok((await request(app).post('/api/ai/chat').send({ message: 'laptop under 60000' })).body.products.length);
});

test('accounts and orders are politely closed, without leaking the server address', async () => {
  for (const [method, url] of [['post', '/api/auth/login'], ['post', '/api/auth/register'], ['get', '/api/orders/myorders'], ['get', '/api/admin/stats'], ['post', '/api/bookings/stay']]) {
    const res = await request(app)[method](url).send({});
    assert.equal(res.status, 503, url);
    assert.doesNotMatch(res.text, /127\.0\.0\.1|mongodb|ECONNREFUSED/i);
  }
});

test('a dead database does not make every visitor wait', async () => {
  await request(app).get('/api/health');
  const started = Date.now();
  await request(app).get('/api/products');
  assert.ok(Date.now() - started < 1000);
});
