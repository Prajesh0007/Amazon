/**
 * Every test file gets its own database, named after the file, so files can run at the same time.
 * TEST_MONGO_URI must point at a server used only for tests: the database is dropped afterwards.
 */
const path = require('path');
const crypto = require('crypto');

const base = new URL(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27099/?directConnection=true');
const dbName = `test_${path.basename(process.argv[1] || 'x').replace(/\W/g, '_')}_${process.pid}`;
process.env.NODE_ENV = 'test';
Object.assign(process.env, { RING_SECONDS: '0', AUTO_ASSIGN: 'off' }); // Everyone sees every job at once, except in dispatch.test.js.
base.pathname = dbName;
process.env.MONGODB_URI = base.href; // The name that comes first, so tests never reach a real database set in .env.
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../app');
const { connectDB } = require('../config/db');
const seed = require('../seed');
const User = require('../models/User');
const Business = require('../models/Business');
const Product = require('../models/Product');
const Captain = require('../models/Captain');
const { SKILLS } = require('../routes/applications');
const { deals } = require('../services/pricing');
const demand = require('../services/demand');

demand.state.on = false; // So prices are the same at any hour. demand.test.js turns it on.
deals.on = false; // And on any day. more.test.js turns them on.

const start = async () => {
  if (!(await connectDB())) throw new Error(`No test database at ${base.host}. See the README.`);
  await seed();
  await Business.updateMany({}, { $unset: { hours: 1 } }); // So tests that order food pass at any hour of the day.
};

const stop = async () => {
  if (!mongoose.connection.name.startsWith('test_')) throw new Error('Refusing to drop a database that is not a test database.');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

let counter = 0;
const PASSWORD = 'correct-horse-battery';
// Hashing is slow on purpose. Doing it once for the shared test password keeps the suite quick.
const passwordHash = bcrypt.hash(PASSWORD, 12);

/** Creates a person directly, then signs in through the API. Each has their own IP, so limits do not mix. */
const person = async (role = 'user', extra = {}) => {
  counter += 1;
  const n = counter;
  const email = `${role}${n}@test.example`;
  const ip = `10.0.${Math.floor(n / 250)}.${(n % 250) + 1}`;
  const user = new User({ name: `${role} ${n}`, email, password: await passwordHash, role, ...extra });
  user.unmarkModified('password');
  await user.save();
  await User.updateOne({ _id: user._id }, { $set: { password: await passwordHash } });
  if (role === 'captain') await Captain.create({ user: user._id, skills: SKILLS });
  const login = await request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({ email, password: PASSWORD });
  if (login.status !== 200) throw new Error(`sign-in failed: ${login.status} ${login.text}`);
  if (role === 'admin') await User.updateOne({ _id: user._id }, { twoStepAt: new Date() }); // twoStep.test.js goes through the real set-up.
  const send = (method) => (url, body) => {
    const call = request(app)[method](url).set('X-Forwarded-For', ip).set('Authorization', `Bearer ${login.body.accessToken}`);
    return body === undefined ? call : call.send(body);
  };
  return { id: String(user._id), email, ip, token: login.body.accessToken, cookie: login.headers['set-cookie'][0].split(';')[0], get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), del: send('delete') };
};

/** An ordinary item from the sample catalogue: no sizes, no prescription, not a test seller's. */
const product = (serviceType, where = {}) => Product.findOne({ serviceType, isActive: true, seller: null, choices: null, needsPrescription: null, stock: { $gt: 0 }, ...where }).lean();

/** Puts every listing that is waiting on sale, as an admin would. */
const approveListings = () => Product.updateMany({ review: 'waiting' }, { $set: { isActive: true }, $unset: { review: 1 } });

const ADDRESS = { address: '12 Hill Road', city: 'Mumbai', postalCode: '400050', country: 'India' };
const orderBody = (items, extra = {}) => ({ items, shippingAddress: ADDRESS, phone: `9${crypto.randomInt(1e8, 1e9)}`, paymentMethod: 'Cash on delivery', idempotencyKey: crypto.randomUUID(), ...extra });

module.exports = { app, request, start, stop, person, product, approveListings, orderBody, ADDRESS, PASSWORD };
