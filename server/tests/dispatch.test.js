const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, person, product, orderBody, ADDRESS } = require('./helpers');
const env = require('../config/env');
const Booking = require('../models/Booking');
const Business = require('../models/Business');
const Captain = require('../models/Captain');
const Order = require('../models/Order');
const { cellOf, deliveryCost, detourKm, ringAt, visitCost } = require('../services/dispatch');

before(start);
after(stop);
afterEach(async () => { env.ringSeconds = 0; env.autoAssign = false; await Captain.updateMany({}, { $set: { onDuty: false } }); });

const NORTH = 1 / 111; // A kilometre, in degrees.
const worker = async (skills, place, extra = {}) => { const one = await person('captain'); await Captain.updateOne({ user: one.id }, { $set: { skills, onDuty: true, ...extra } }); if (place) assert.equal((await one.put('/api/captain/place', { place })).status, 204); return one; };
const line = (item) => [{ product: String(item._id), qty: 1 }];
const open = async (who) => (await who.get('/api/deliveries')).body.open;
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000);
const age = (Model, id, minutes) => Model.collection.updateOne({ _id: new Model({ _id: id })._id }, { $set: { createdAt: minutesAgo(minutes) } });

test('the circle grows with the wait, until everyone on duty is in it', () => {
  env.ringSeconds = 60;
  assert.deepEqual([0, 1.5, 3, 4.5, 6].map((minutes) => ringAt(minutesAgo(minutes))), [3, 5, 9, 11, Infinity]);
});

test('every kind of live order goes to those nearest first', async () => {
  env.ringSeconds = 60;
  const buyer = await person();
  const goods = [await product('Food'), await product('Grocery'), await product('Pharmacy'), await product('Shopping')];
  const skills = ['Food delivery', 'Grocery delivery', 'Medicine delivery', 'Shopping delivery'];
  for (const item of goods) {
    const { lat, lng } = (await Business.findById(item.business).lean()).location.coordinates;
    const [close, middle, away] = [await worker(skills, { lat: lat + 0.5 * NORTH, lng }), await worker(skills, { lat: lat + 6 * NORTH, lng }), await worker(skills, { lat: lat + 60 * NORTH, lng })];
    const hidden = await worker(skills); // Shares no place.
    const { body: order } = await buyer.post('/api/orders', orderBody(line(item)));
    const sees = async (who) => (await open(who)).some((row) => row._id === order._id);
    assert.deepEqual([await sees(close), await sees(middle), await sees(away), await sees(hidden)], [true, false, false, false], item.serviceType);
    assert.equal((await middle.post(`/api/deliveries/${order._id}/accept`)).status, 409, 'not even by asking directly');
    await age(Order, order._id, 3);
    assert.deepEqual([await sees(middle), await sees(away)], [true, false]);
    await age(Order, order._id, 9);
    assert.deepEqual([await sees(away), await sees(hidden)], [true, true], 'nobody is left waiting for ever');
    assert.equal((await close.post(`/api/deliveries/${order._id}/accept`)).status, 204);
    await buyer.post(`/api/orders/${order._id}/cancel`);
  }
});

test('the partner desk gets every list it draws', async () => {
  const { body } = await (await worker(['Food delivery', 'Stay welcome'], DOOR)).get('/api/deliveries');
  for (const list of ['skills', 'mine', 'open', 'myStays', 'openStays']) assert.ok(Array.isArray(body[list]), list);
  assert.equal(body.here.hex.length, 6);
});

test('someone already carrying an order is shown what lies on their way', () => {
  const at = (north, east = 0) => ({ lat: 19 + north * NORTH, lng: 72.85 + east * NORTH });
  const trip = [at(5), at(10)]; // To a shop 5 km up the road, then a door at 10 km.
  assert.ok(detourKm(at(0), trip, at(3), at(8)) < 0.2, 'both ends lie on the way');
  assert.ok(detourKm(at(0), trip, at(3, 6), at(8)) > 5, 'a shop off to the side does not');
  assert.ok(detourKm(at(0), trip, at(8), at(3)) > 9, 'and its door cannot come before its shop');
  const cost = (km, more = {}) => deliveryCost({ km, createdAt: Date.now(), ...more });
  assert.ok(cost(1) < cost(3));
  assert.ok(cost(1, { readyAt: Date.now() + 40 * 60_000 }) > cost(3), 'no use standing at a kitchen that is still cooking');
  assert.ok(cost(3, { createdAt: Date.now() - 30 * 60_000 }) < cost(1), 'one that has waited long moves up');
});

const tomorrow = (hour) => `${new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:30:00Z`;
const DOOR = { lat: 19.06, lng: 72.83 };
const bookVisit = async (who, service, more = {}) => who.post('/api/bookings/home-service', { service: String(service._id), scheduledFor: tomorrow(5), address: '4 Carter Road, Bandra', at: DOOR, ...more });

test('a home visit is given to the best professional nearby, and passed on when they cannot come', async () => {
  env.autoAssign = true;
  const tap = await product('HomeService', { category: 'Plumbing' });
  const near = (km) => ({ lat: DOOR.lat + km * NORTH, lng: DOOR.lng });
  const [good, poor, far, wrong, rider, customer] = [
    await worker(['Plumbing'], near(1.5), { rating: 4.9, numRatings: 20 }), await worker(['Plumbing'], near(1), { rating: 2.5, numRatings: 20 }),
    await worker(['Plumbing'], near(15), { rating: 5, numRatings: 50 }), await worker(['Electrical'], near(0.2)), await worker(['Ride', 'Food delivery'], near(0.1)), await person()];
  const { status, body } = await bookVisit(customer, tap);
  assert.deepEqual([status, body.status, body.captain], [201, 'Confirmed', good.id]);
  assert.equal((await good.get('/api/captain/jobs')).body.mine[0]._id, body._id);
  const holder = async () => String((await Booking.findById(body._id)).captain);
  assert.equal((await good.post(`/api/captain/jobs/${body._id}/release`)).status, 204);
  assert.equal(await holder(), poor.id, 'the next best');
  await poor.post(`/api/captain/jobs/${body._id}/release`);
  assert.equal(await holder(), far.id, 'the circle widens');
  await far.post(`/api/captain/jobs/${body._id}/release`);
  const left = await Booking.findById(body._id);
  assert.deepEqual([left.status, left.captain], ['Pending', undefined], 'never someone of another trade');
  for (const other of [wrong, rider]) assert.deepEqual((await other.get('/api/captain/jobs')).body.mine, []);
  const fresh = await worker(['Plumbing'], undefined, { onDuty: false });
  await fresh.put('/api/captain/duty', { onDuty: true });
  assert.equal(await holder(), fresh.id, 'whoever comes on duty next gets it');
});

test('visits at the same hour go to different people, even when booked at the same moment', async () => {
  env.autoAssign = true;
  const tap = await product('HomeService', { category: 'Electrical' });
  const team = [await worker(['Electrical'], DOOR), await worker(['Electrical'], DOOR), await worker(['Electrical'], DOOR)];
  const customers = await Promise.all([1, 2, 3, 4].map(() => person()));
  const booked = await Promise.all(customers.map((who) => bookVisit(who, tap)));
  const got = booked.map(({ body }) => body.captain).filter(Boolean);
  assert.deepEqual([...new Set(got)].sort(), team.map((one) => one.id).sort());
  assert.equal(booked.filter(({ body }) => body.status === 'Pending').length, 1, 'the fourth waits for someone to be free');
});

test('a customer still gets the person they asked for', async () => {
  env.autoAssign = true;
  const tap = await product('HomeService', { category: 'Cleaning' });
  const [best, asked, customer] = [await worker(['Cleaning'], DOOR, { rating: 5, numRatings: 9 }), await worker(['Cleaning'], { lat: DOOR.lat + 9 * NORTH, lng: DOOR.lng }, { rating: 3, numRatings: 2 }), await person()];
  assert.equal((await bookVisit(customer, tap, { worker: asked.id })).body.captain, asked.id);
  assert.equal((await bookVisit(customer, tap, { scheduledFor: tomorrow(10) })).body.captain, best.id);
  assert.ok(visitCost({ km: 1, rating: 4, numRatings: 3, busy: 0 }) < visitCost({ km: 1, rating: 4, numRatings: 3, busy: 2 }), 'work is shared out');
});

test('looking for partners uses the index and not every order', async () => {
  const cell = cellOf(DOOR);
  assert.equal(cell.length, 15);
  const plan = JSON.stringify(await Order.find({ status: 'Placed', cell: { $in: [cell] } }).explain('queryPlanner'));
  assert.ok(plan.includes('status_1_cell_1') && !plan.includes('COLLSCAN'));
  assert.ok(ADDRESS);
});
