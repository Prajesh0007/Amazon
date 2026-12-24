const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { app, request, start, stop, person, product } = require('./helpers');
const migrate = require('../migrate');
const Captain = require('../models/Captain');
const Product = require('../models/Product');
const StockAlert = require('../models/StockAlert');
const PointsEntry = require('../models/PointsEntry');

before(start);
after(stop);

test('records in the old shape move to the new one, twice without harm', async () => {
  const [user, captain, seller] = [await person(), await person('captain'), await person('seller')];
  const [milk, mug] = [await product('Grocery'), await product('Shopping')];
  const id = (value) => new mongoose.Types.ObjectId(String(value));
  const raw = (name) => mongoose.connection.collection(name);
  await raw('users').updateOne({ _id: id(user.id) }, { $set: {
    address: { address: '1 Old Street', city: 'Pune', postalCode: '411001', country: 'India' },
    addresses: [{ _id: id('a'.repeat(24)), label: 'Office', address: '2 New Street', city: 'Pune', postalCode: '411002' }],
    points: 40, wishlist: [{ product: milk._id, list: 'Gifts', price: 999 }],
    lists: [{ _id: id('b'.repeat(24)), name: 'Sunday', items: [{ product: milk._id, qty: 3, choice: '' }] }],
  } });
  await raw('users').updateOne({ _id: id(captain.id) }, { $set: { onDuty: true, rating: 4.5, numRatings: 2 } });
  await Captain.deleteMany({ user: captain.id }); // Kept in the user record back then.
  await raw('products').updateOne({ _id: mug._id }, { $set: { seller: { name: 'Old name', id: id(seller.id) }, manufacturer: 'Old', waiting: [id(user.id)] } });
  await raw('products').updateOne({ _id: milk._id }, { $set: { seller: { name: 'Fresh Lane' } } });

  const oldPhoto = (await raw('photos').insertOne({ owner: id(seller.id), type: 'image/png', image: Buffer.alloc(77, 1) })).insertedId;

  const apples = await Product.findOne({ name: 'Red apples, 1 kg' }).lean();
  await raw('carts').updateOne({ user: id(user.id) }, { $set: { items: [{ product: apples._id, qty: 2, choice: '' }, { product: mug._id, qty: 1, choice: '' }] } }, { upsert: true });

  const old = (await raw('orders').insertOne({ user: id(user.id), status: 'Packed', idempotencyKey: 'before-pins' })).insertedId;

  await migrate();
  await migrate();

  assert.match((await raw('orders').findOne({ _id: old })).pin, /^\d{4}$/);

  assert.deepEqual((await raw('carts').findOne({ user: id(user.id) })).items.map((line) => line.choice), ['1 kg', '']);

  assert.equal((await raw('photos').findOne({ _id: oldPhoto })).bytes, 77);

  const me = (await user.get('/api/auth/me')).body.user;
  assert.equal(me.address.address, '1 Old Street');
  assert.deepEqual(me.addresses.map((entry) => entry.label), ['Office']);
  const [saved] = (await user.get('/api/auth/wishlist')).body.items;
  assert.deepEqual([saved.list, saved.price], ['Gifts', 999]);
  const lists = (await user.get('/api/cart/lists')).body;
  assert.deepEqual([lists.length, lists[0].name, lists[0].items[0].qty], [1, 'Sunday', 3]);
  assert.deepEqual((await PointsEntry.find({ user: user.id }).lean()).map((entry) => [entry.amount, entry.reason]), [[40, 'opening']]);
  assert.deepEqual([(await captain.get('/api/captain/summary')).body.rating, await Captain.countDocuments({ user: captain.id, onDuty: true })], [4.5, 1]);
  assert.equal(await StockAlert.countDocuments({ product: mug._id, user: user.id }), 1);
  const shown = (await request(app).get(`/api/products/${mug._id}`)).body;
  assert.equal(shown.seller.id, seller.id);
  assert.equal(shown.seller.name, 'seller 3', 'the name comes from the account, not an old copy');
  assert.equal((await request(app).get(`/api/products/${milk._id}`)).body.seller.name, 'Crawford Greens');
  const record = await raw('users').findOne({ _id: id(user.id) });
  assert.deepEqual(['address', 'wishlist', 'lists', 'onDuty'].filter((field) => field in record), []);
});
