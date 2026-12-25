const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, PASSWORD } = require('./helpers');
const env = require('../config/env');
const User = require('../models/User');
const { codeAt, STEP_MS } = require('../services/twoStep');

before(start);
after(stop);

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const bytes = (text) => Buffer.from([...text].map((letter) => LETTERS.indexOf(letter).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map((bits) => parseInt(bits, 2)));
const codeFrom = (secret, later = 0) => codeAt(bytes(secret), Math.floor(Date.now() / STEP_MS) + later);
const wrongFor = (secret) => ['111111', '222222', '333333', '444444'].find((code) => ![-2, -1, 0, 1, 2].some((later) => codeFrom(secret, later) === code));

/** Signs in from its own address each time, so only the limit of the account itself is being tested. */
let visits = 0;
const signIn = (who, code, password = PASSWORD) => { visits += 1; return request(app).post('/api/auth/login').set('X-Forwarded-For', `10.9.${Math.floor(visits / 250)}.${(visits % 250) + 1}`).send({ email: who.email, password, ...(code && { code }) }); };
/** An admin who has not connected a phone yet. */
const newAdmin = async () => { const who = await person('admin'); await User.updateOne({ _id: who.id }, { $unset: { twoStepAt: 1 } }); return who; };
const connected = async () => {
  const who = await newAdmin();
  const { body: { secret } } = await who.post('/api/auth/two-step/start', { password: PASSWORD });
  const { body } = await who.post('/api/auth/two-step/confirm', { code: codeFrom(secret) });
  return { who, secret, backup: body.backup, token: body.accessToken };
};

test('the digits are the ones every authenticator app shows', () => {
  // From RFC 6238, appendix B.
  const secret = Buffer.from('12345678901234567890');
  assert.deepEqual([59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000].map((seconds) => codeAt(secret, Math.floor(seconds / 30))), ['287082', '081804', '050471', '005924', '279037', '353130']);
});

test('an admin can do nothing anywhere until a phone is connected', async () => {
  const who = await newAdmin();
  const some = '64b000000000000000000001';
  for (const path of ['/api/admin/stats', '/api/admin/users', `/api/orders/${some}`, '/api/prescriptions/queue', '/api/help', '/api/notices']) {
    const { status } = await who.get(path);
    assert.ok(status === 403 || (status === 404 && path.includes('queue')), `${path} ${status}`);
  }
  assert.equal((await who.get('/api/auth/me')).body.user.twoStep, false);
  assert.equal((await who.post('/api/auth/two-step/start', { password: 'not-the-password' })).status, 400);
  assert.equal((await who.post('/api/auth/two-step/confirm', { code: '123456' })).status, 409, 'nothing was started');
  const { body: { secret, link } } = await who.post('/api/auth/two-step/start', { password: PASSWORD });
  assert.ok(link.startsWith('otpauth://totp/') && link.includes(`secret=${secret}`));
  assert.equal((await who.post('/api/auth/two-step/confirm', { code: wrongFor(secret) })).status, 400);
  assert.equal((await who.get('/api/admin/stats')).status, 403, 'still closed after a wrong code');
  const { status, body } = await who.post('/api/auth/two-step/confirm', { code: codeFrom(secret) });
  assert.deepEqual([status, body.user.twoStep, body.backup.length], [200, true, 8]);
  assert.equal((await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${body.accessToken}`)).status, 200);
  assert.equal((await who.get('/api/admin/stats')).status, 401, 'whoever was signed in without a code is out');
  assert.deepEqual((await request(app).post('/api/auth/refresh').set('x-app', 'web').set('Cookie', who.cookie)).body.user, null);
});

test('the password alone no longer signs an admin in', async () => {
  const { who, secret } = await connected();
  const first = await signIn(who);
  assert.deepEqual([first.status, first.body, first.headers['set-cookie']], [200, { needsCode: true }, undefined]);
  assert.equal((await signIn(who, wrongFor(secret))).status, 401);
  assert.equal((await signIn(who, codeFrom(secret, 1), 'not-the-password')).status, 401);
  const code = codeFrom(secret, 1);
  const both = await Promise.all([signIn(who, code), signIn(who, code)]);
  assert.deepEqual(both.map(({ status }) => status).sort(), [200, 401], 'one code signs in once, even at the same moment');
  assert.equal((await signIn(await person())).body.user.role, 'user', 'nobody else is asked');
});

test('guessing stops after five tries, however many come at once and from wherever', async () => {
  const { who, secret } = await connected();
  const bad = wrongFor(secret);
  const answers = (await Promise.all(Array.from({ length: 12 }, () => signIn(who, bad)))).map(({ status }) => status);
  assert.equal(answers.filter((status) => status === 401).length, 5);
  assert.equal(answers.filter((status) => status === 429).length, 7);
  assert.equal((await signIn(who, codeFrom(secret, 1))).status, 429, 'not even the right one for a while');
  await User.updateOne({ _id: who.id }, { 'twoStep.until': new Date(Date.now() - 1000) });
  assert.equal((await signIn(who, codeFrom(secret, 1))).status, 200);
});

test('a backup code works once, and moves the account to a new phone', async () => {
  const { who, secret, backup, token } = await connected();
  assert.equal((await signIn(who, backup[0].toLowerCase())).status, 200);
  assert.equal((await signIn(who, backup[0])).status, 401);
  const send = (path, body) => request(app).post(path).set('X-Forwarded-For', '10.8.0.1').set('Authorization', `Bearer ${token}`).send(body);
  assert.equal((await send('/api/auth/two-step/start', { password: PASSWORD })).status, 400, 'a stolen session cannot swap the phone');
  const { body: next } = await send('/api/auth/two-step/start', { password: PASSWORD, code: backup[1] });
  assert.equal((await signIn(who, codeFrom(secret, 1))).status, 200, 'the old phone works until the new one is confirmed');
  assert.equal((await send('/api/auth/two-step/confirm', { code: codeFrom(next.secret) })).status, 200);
  assert.equal((await signIn(who, codeFrom(secret, 1))).status, 401);
  assert.equal((await signIn(who, backup[2])).status, 401, 'old backup codes are gone');
  assert.equal((await signIn(who, codeFrom(next.secret, 1))).status, 200);
});

test('the secret never leaves the server again and is not readable in the database', async () => {
  const { who, secret, backup, token } = await connected();
  const kept = JSON.stringify(await User.findById(who.id).select('+twoStep').lean());
  assert.ok(!kept.includes(secret) && !kept.includes(bytes(secret).toString('base64')) && !backup.some((code) => kept.includes(code.replaceAll('-', ''))));
  for (const path of ['/api/auth/me', '/api/auth/export', '/api/admin/users']) {
    const { status, text } = await request(app).get(path).set('Authorization', `Bearer ${token}`);
    assert.equal(status, 200);
    assert.ok(!/"twoStep":\{|backup|pending"/.test(text), path);
  }
  assert.equal((await (await person()).post('/api/auth/two-step/start', { password: PASSWORD })).status, 403, 'only for admins');
  const before = env.jwtSecret;
  env.jwtSecret = 'another-secret-'.repeat(4);
  try {
    assert.equal((await signIn(who, codeFrom(secret, 1))).status, 401);
    assert.equal((await signIn(who, backup[0])).status, 200, 'a backup code still opens it after JWT_SECRET is changed');
  } finally { env.jwtSecret = before; }
});
