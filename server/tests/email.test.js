const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { app, request, start, stop, person, product, orderBody, PASSWORD } = require('./helpers');
const env = require('../config/env');
const EmailLink = require('../models/EmailLink');
const User = require('../models/User');

// Stands in for the email service, so no real email is ever sent.
const sent = [];
const post = http.createServer((req, res) => {
  let body = '';
  req.on('data', (part) => { body += part; });
  req.on('end', () => { sent.push({ ...JSON.parse(body), key: req.headers.authorization, agent: req.headers['user-agent'] }); res.end('{}'); });
});

before(async () => {
  await start();
  await new Promise((ready) => { post.listen(0, '127.0.0.1', ready); });
  Object.assign(env, { resendKey: 'test-only', mailFrom: 'Town <town@example.test>', resendUrl: `http://127.0.0.1:${post.address().port}`, siteUrl: 'https://town.example' });
});
after(async () => { post.close(); await stop(); });

const call = (url, body, ip = '10.7.0.1') => request(app).post(`/api/auth${url}`).set('X-Forwarded-For', ip).set('Host', 'evil.example').send(body);
const signIn = (email, password) => call('/login', { email, password }, '10.7.0.9');
const tokenIn = (mail) => mail.text.match(/#(\S+)/)[1];

test('a forgotten password is replaced through a link that works once', async () => {
  const user = await person();
  sent.length = 0;
  assert.equal((await call('/forgot', { email: 'nobody@example.test' })).status, 204);
  assert.equal(sent.length, 0);
  assert.equal((await call('/forgot', { email: user.email })).status, 204, 'the same answer as for a stranger');
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].to, sent[0].key, Boolean(sent[0].agent)], [[user.email], 'Bearer test-only', true]);
  assert.match(sent[0].text, /https:\/\/town\.example\/reset#/, 'never the address in the request');
  const token = tokenIn(sent[0]);
  assert.equal(JSON.stringify(await EmailLink.find().lean()).includes(token), false, 'only a hash is kept');

  assert.equal((await call('/verify', { token })).status, 400, 'a link does only its own job');
  assert.equal((await call('/reset', { token, password: 'password1' })).status, 400);
  const both = await Promise.all([call('/reset', { token, password: 'a-brand-new-one-1' }), call('/reset', { token, password: 'a-brand-new-one-2' })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [204, 400]);
  assert.equal((await user.get('/api/auth/me')).status, 401, 'everyone is signed out');
  assert.equal((await signIn(user.email, PASSWORD)).status, 401);
  const works = both[0].status === 204 ? 'a-brand-new-one-1' : 'a-brand-new-one-2';
  assert.equal((await signIn(user.email, works)).status, 200);
});

test('an old link does not work', async () => {
  const user = await person();
  await call('/forgot', { email: user.email }, '10.7.0.2');
  await EmailLink.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await call('/reset', { token: tokenIn(sent.at(-1)), password: 'a-brand-new-one-1' }, '10.7.0.2')).status, 400);
});

test('a new email is confirmed, and only then gets order news', async () => {
  sent.length = 0;
  await call('/register', { name: 'Asha Rao', email: 'asha.mail@example.test', password: 'long-enough-pass' }, '10.7.0.3');
  assert.match(sent[0].text, /\/verify#/);
  assert.equal((await call('/verify', { token: tokenIn(sent[0]) }, '10.7.0.3')).status, 204);
  assert.equal((await User.findOne({ email: 'asha.mail@example.test' })).emailVerified, true);

  const [known, unknown, admin] = [await person('user', { emailVerified: true }), await person(), await person('admin')];
  const milk = String((await product('Grocery'))._id);
  sent.length = 0;
  for (const who of [known, unknown]) {
    const { body } = await who.post('/api/orders', orderBody([{ product: milk, qty: 1 }]));
    await admin.patch(`/api/orders/${body._id}/status`, { status: 'Packed' });
  }
  assert.deepEqual(sent.map((mail) => mail.to[0]), [known.email]);
  assert.match(sent[0].subject, /is packed/);
});

test('without a key nothing is sent and nothing breaks', async () => {
  env.resendKey = '';
  assert.equal((await call('/forgot', { email: 'x@example.test' }, '10.7.0.4')).status, 503);
  assert.equal((await call('/register', { name: 'No Mail', email: 'nomail@example.test', password: 'long-enough-pass' }, '10.7.0.4')).status, 201);
  env.resendKey = 'test-only';
});
