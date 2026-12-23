const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { app, request, start, stop, person, PASSWORD } = require('./helpers');
const User = require('../models/User');
const Session = require('../models/Session');

before(start);
after(stop);

const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
const refresh = (cookie) => request(app).post('/api/auth/refresh').set('X-App', 'web').set('Cookie', cookie);

test('sign-up returns a user without the password and sets a protected cookie', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: 'Asha Rao', email: ' ASHA@Test.example ', password: 'a-long-passphrase' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'asha@test.example');
  assert.equal(JSON.stringify(res.body).includes('password'), false);
  assert.match(res.headers['set-cookie'][0], /HttpOnly/);
  assert.match(res.headers['set-cookie'][0], /SameSite=Strict/);
});

test('sign-up ignores a role sent by the browser', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: 'Mallory', email: 'mallory@test.example', password: 'a-long-passphrase', role: 'admin', status: 'active', tokenVersion: 9 });
  assert.equal(res.body.user.role, 'user');
  assert.equal((await User.findOne({ email: 'mallory@test.example' })).role, 'user');
});

test('weak, short and oversized passwords are refused', async () => {
  for (const password of ['short', 'password123', 'x'.repeat(73)]) {
    const res = await request(app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@test.example', password });
    assert.equal(res.status, 400, password.slice(0, 12));
  }
});

test('passwords are stored hashed', async () => {
  const user = await User.findOne({ email: 'asha@test.example' }).select('+password');
  assert.match(user.password, /^\$2[aby]\$12\$/);
});

test('query operators in the sign-in form are refused', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
  assert.equal(res.status, 400);
});

test('an unknown email and a wrong password get the same answer', async () => {
  const a = await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.0.1').send({ email: 'nobody@test.example', password: 'whatever-it-is' });
  const b = await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.9.0.2').send({ email: 'asha@test.example', password: 'whatever-it-is' });
  assert.equal(a.status, 401);
  assert.deepEqual([a.status, a.body], [b.status, b.body]);
});

test('guessing is blocked after 8 tries, but the owner can still sign in from elsewhere', async () => {
  const user = await person();
  const attempt = (ip, password) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({ email: user.email, password });
  for (let i = 0; i < 8; i += 1) assert.equal((await attempt('10.9.1.1', `guess-number-${i}`)).status, 401);
  assert.equal((await attempt('10.9.1.1', PASSWORD)).status, 429);
  assert.equal((await attempt('10.9.1.2', PASSWORD)).status, 200);
});

test('forged, unsigned and expired tokens are refused', async () => {
  const user = await person();
  const claims = { tv: 0 };
  const options = { subject: user.id, issuer: 'amazon-clone', audience: 'web' };
  const bad = [
    'not-a-token',
    jwt.sign(claims, 'the-wrong-secret', options),
    jwt.sign(claims, '', { ...options, algorithm: 'none' }),
    jwt.sign(claims, process.env.JWT_SECRET, { ...options, expiresIn: -10 }),
    jwt.sign(claims, process.env.JWT_SECRET, { subject: user.id }),
    jwt.sign(claims, process.env.JWT_SECRET, { ...options, algorithm: 'HS512' }),
  ];
  for (const token of bad) {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 401, token.slice(0, 20));
  }
});

test('refreshing swaps the token, and replaying an old one ends the whole session', async () => {
  const user = await person();
  const first = await refresh(user.cookie);
  assert.equal(first.body.user.email, user.email);
  const newCookie = cookieOf(first);
  assert.notEqual(newCookie, user.cookie);

  // Pretend the old token was used well outside the grace period.
  await Session.updateMany({ user: user.id, usedAt: { $ne: null } }, { $set: { usedAt: new Date(Date.now() - 120_000) } });
  assert.equal((await refresh(user.cookie)).body.user, null);
  assert.equal((await refresh(newCookie)).body.user, null, 'the thief and the owner are both signed out');
});

test('two tabs refreshing together both stay signed in', async () => {
  const user = await person();
  const [a, b] = await Promise.all([refresh(user.cookie), refresh(user.cookie)]);
  assert.equal(a.body.user?.email, user.email);
  assert.equal(b.body.user?.email, user.email);
});

test('refresh tokens are stored only as hashes', async () => {
  const user = await person();
  const raw = user.cookie.slice(3);
  assert.equal(await Session.countDocuments({ tokenHash: raw }), 0);
  assert.equal(await Session.countDocuments({ user: user.id }), 1);
});

test('refresh and sign-out refuse requests without the app header', async () => {
  const user = await person();
  assert.equal((await request(app).post('/api/auth/refresh').set('Cookie', user.cookie)).status, 403);
  assert.equal((await request(app).post('/api/auth/logout').set('Cookie', user.cookie)).status, 403);
});

test('signing out ends the session', async () => {
  const user = await person();
  await request(app).post('/api/auth/logout').set('X-App', 'web').set('Cookie', user.cookie).expect(204);
  assert.equal((await refresh(user.cookie)).body.user, null);
});

test('changing the password signs out other devices at once', async () => {
  const user = await person();
  assert.equal((await user.post('/api/auth/password', { currentPassword: 'wrong-one-here', newPassword: 'brand-new-passphrase' })).status, 400);
  const changed = await user.post('/api/auth/password', { currentPassword: PASSWORD, newPassword: 'brand-new-passphrase' });
  assert.equal(changed.status, 200);
  assert.equal((await user.get('/api/auth/me')).status, 401, 'the old access token stops working');
  assert.equal((await refresh(user.cookie)).body.user, null, 'the old cookie stops working');
});

test('a profile update cannot change the role or email', async () => {
  const user = await person();
  const res = await user.patch('/api/auth/me', { name: 'New Name', role: 'admin', email: 'x@y.example' });
  assert.equal(res.body.user.name, 'New Name');
  assert.equal(res.body.user.role, 'user');
  assert.equal(res.body.user.email, user.email);
});

test('ADMIN_EMAIL makes the first admin only', async () => {
  const env = require('../config/env');
  const signIn = async (who) => (await request(app).post('/api/auth/login').set('X-Forwarded-For', who.ip).send({ email: who.email, password: PASSWORD })).body.user.role;
  await User.updateMany({ role: 'admin' }, { role: 'user' });
  const [owner, next] = [await person(), await person()];
  env.adminEmail = owner.email;
  assert.equal(await signIn(owner), 'admin');
  env.adminEmail = next.email;
  assert.equal(await signIn(next), 'user', 'there is an admin already');
  env.adminEmail = '';
});

test('the wishlist keeps real products and drops duplicates and unknown ids', async () => {
  const user = await person();
  const { body } = await request(app).get('/api/products?limit=2');
  const [a, b] = body.products.map((p) => p._id);
  const res = await user.put('/api/auth/wishlist', { items: [{ product: a }, { product: a, list: 'Gifts' }, { product: b }, { product: 'f'.repeat(24) }] });
  assert.equal(res.body.items.length, 2);
  assert.equal(res.body.items.find((i) => i.product._id === a).list, 'Gifts');
});
