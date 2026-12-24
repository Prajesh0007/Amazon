const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, PASSWORD } = require('./helpers');
const Product = require('../models/Product');
const StayNight = require('../models/StayNight');
const Booking = require('../models/Booking');

before(start);
after(stop);

const day = (offset) => new Date(Date.now() + 5.5 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const BANDRA = { address: 'Bandra Station', lat: 19.0544, lng: 72.8406 };
const AIRPORT = { address: 'Airport T2', lat: 19.0974, lng: 72.8745 };
const noonInIndia = (offset) => `${day(offset)}T06:30:00Z`;

test('anyone can see fares, and longer or bigger costs more', async () => {
  const res = await request(app).post('/api/bookings/ride-quote').send({ pickup: BANDRA, drop: AIRPORT });
  assert.equal(res.status, 200);
  assert.ok(res.body.distanceKm > 5 && res.body.distanceKm < 12, `distance was ${res.body.distanceKm}`);
  const fare = (name) => res.body.options.find((o) => o.name === name).fare;
  assert.ok(fare('Bike') < fare('Auto') && fare('Auto') < fare('SUV'));
});

test('silly ride requests are refused', async () => {
  const quote = (pickup, drop) => request(app).post('/api/bookings/ride-quote').send({ pickup, drop });
  assert.equal((await quote(BANDRA, BANDRA)).status, 400);
  assert.equal((await quote(BANDRA, { address: 'Delhi', lat: 28.6, lng: 77.2 })).status, 400);
  assert.equal((await quote(BANDRA, { address: 'Paris', lat: 48.8, lng: 2.3 })).status, 400);
});

test('a ride goes from request to paid, with real earnings', async () => {
  const [rider, captain, other] = [await person(), await person('captain'), await person('captain')];
  const bike = await product('Ride', { name: 'Bike' });
  const booked = await rider.post('/api/bookings/ride', { service: String(bike._id), pickup: BANDRA, drop: AIRPORT, totalPrice: 1 });
  assert.equal(booked.status, 201);
  assert.ok(booked.body.totalPrice > 50, 'the fare is worked out by the server');
  assert.equal((await rider.post('/api/bookings/ride', { service: String(bike._id), pickup: BANDRA, drop: AIRPORT })).status, 409, 'one ride at a time');

  const accept = `/api/captain/jobs/${booked.body._id}/accept`;
  assert.equal((await captain.post(accept)).status, 409, 'off duty');
  await captain.put('/api/captain/duty', { onDuty: true });
  await other.put('/api/captain/duty', { onDuty: true });

  const { open } = (await captain.get('/api/captain/jobs')).body;
  const seen = open.find((job) => job._id === booked.body._id);
  assert.ok(seen);
  assert.equal(seen.customer, undefined, 'the customer is hidden until the job is accepted');

  const race = await Promise.all([captain.post(accept), other.post(accept)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const [winner, loser] = race[0].status === 200 ? [captain, other] : [other, captain];

  const advance = `/api/captain/jobs/${booked.body._id}/advance`;
  assert.equal((await loser.post(advance)).status, 404);
  assert.equal((await winner.post(advance)).body.status, 'Arriving');
  assert.equal((await rider.post(`/api/bookings/${booked.body._id}/cancel`)).status, 409);
  assert.match(booked.body.pin, /^\d{4}$/);
  assert.equal((await winner.post(advance)).status, 400, 'the ride starts only with the PIN');
  assert.equal(JSON.stringify((await winner.get('/api/captain/jobs')).body).includes(`"pin":`), false, 'the captain is not shown it');
  assert.equal((await winner.post(advance, { pin: booked.body.pin })).body.status, 'In-Progress');
  assert.equal((await winner.post(advance)).body.status, 'Completed');
  assert.equal((await winner.post(advance)).status, 409);

  const summary = (await winner.get('/api/captain/summary')).body;
  assert.equal(summary.completedJobs, 1);
  assert.equal(summary.earnings, Math.round(booked.body.totalPrice * 0.8));
  assert.equal((await Booking.findById(booked.body._id)).paymentStatus, 'Paid');
});

test('a captain cannot take their own booking', async () => {
  const captain = await person('captain');
  await captain.put('/api/captain/duty', { onDuty: true });
  const bike = await product('Ride', { name: 'Bike' });
  const { body } = await captain.post('/api/bookings/ride', { service: String(bike._id), pickup: BANDRA, drop: AIRPORT });
  assert.equal((await captain.post(`/api/captain/jobs/${body._id}/accept`)).status, 409);
});

test('a stay is priced per night with tax', async () => {
  const user = await person();
  const stay = await product('Stay', { stock: { $gte: 3 } });
  const res = await user.post('/api/bookings/stay', { service: String(stay._id), checkIn: day(3), checkOut: day(6), guests: 2 });
  assert.equal(res.status, 201);
  assert.equal(res.body.nights, 3);
  assert.equal(res.body.totalPrice, Math.round(stay.price * 3 * (stay.price <= 7500 ? 1.05 : 1.18)));
  assert.equal(res.body.status, 'Confirmed');
});

test('five people racing for the last two rooms: exactly two get one, and no nights leak', async () => {
  const stay = await product('Stay', { category: 'Cabins' });
  await Product.updateOne({ _id: stay._id }, { stock: 2 });
  const people = await Promise.all(Array.from({ length: 5 }, () => person()));
  const results = await Promise.all(people.map((p) => p.post('/api/bookings/stay', { service: String(stay._id), checkIn: day(10), checkOut: day(13), guests: 1 })));
  const won = results.filter((r) => r.status === 201).length;
  assert.equal(won, 2);
  const nights = await StayNight.find({ product: stay._id, night: { $gte: day(10), $lt: day(13) } }).lean();
  nights.forEach((n) => assert.equal(n.booked, won, `night ${n.night}`));
});

test('cancelling a stay frees its nights', async () => {
  const [a, b] = [await person(), await person()];
  const stay = await product('Stay', { stock: 1 });
  const body = { service: String(stay._id), checkIn: day(20), checkOut: day(22), guests: 1 };
  const first = await a.post('/api/bookings/stay', body);
  assert.equal((await b.post('/api/bookings/stay', body)).status, 409);
  assert.equal((await b.post(`/api/bookings/${first.body._id}/cancel`)).status, 404, 'not theirs');
  assert.equal((await a.post(`/api/bookings/${first.body._id}/cancel`)).status, 200);
  assert.equal((await b.post('/api/bookings/stay', body)).status, 201);
});

test('impossible dates and too many guests are refused', async () => {
  const user = await person();
  const stay = await product('Stay');
  const book = (checkIn, checkOut, guests = 1) => user.post('/api/bookings/stay', { service: String(stay._id), checkIn, checkOut, guests });
  assert.equal((await book(day(-2), day(1))).status, 400);
  assert.equal((await book(day(5), day(5))).status, 400);
  assert.equal((await book(day(5), day(4))).status, 400);
  assert.equal((await book(day(5), day(50))).status, 400);
  assert.equal((await book('2026-02-31', day(5))).status, 400);
  assert.equal((await book(day(5), day(6), 25)).status, 400);
});

test('home visits need a sensible time and an address', async () => {
  const user = await person();
  const service = await product('HomeService');
  const book = (scheduledFor, address = '4 Carter Road, Bandra') => user.post('/api/bookings/home-service', { service: String(service._id), scheduledFor, address });
  assert.equal((await book(noonInIndia(2))).status, 201);
  assert.equal((await book(new Date().toISOString())).status, 400);
  assert.equal((await book(`${day(2)}T20:30:00Z`)).status, 400, '2 am in India');
  assert.equal((await book(noonInIndia(2), 'x')).status, 400);
});

test('people cannot read each other\'s bookings', async () => {
  const [owner, stranger] = [await person(), await person()];
  const service = await product('HomeService');
  const { body } = await owner.post('/api/bookings/home-service', { service: String(service._id), scheduledFor: noonInIndia(3), address: '9 Pali Hill, Bandra' });
  assert.equal((await stranger.get(`/api/bookings/${body._id}`)).status, 404);
  assert.equal((await stranger.get('/api/bookings')).body.length, 0);
  assert.equal((await owner.get('/api/bookings')).body.length, 1);
});

test('two rides requested at the same moment: only one is made', async () => {
  const rider = await person();
  const bike = await product('Ride', { name: 'Bike' });
  const body = { service: String(bike._id), pickup: BANDRA, drop: AIRPORT };
  const results = await Promise.all([1, 2, 3].map(() => rider.post('/api/bookings/ride', body)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal(await Booking.countDocuments({ user: rider.id }), 1);
});

test('a captain takes one ride at a time, even with two quick taps', async () => {
  const [captain, a, b] = [await person('captain'), await person(), await person()];
  await captain.put('/api/captain/duty', { onDuty: true });
  const bike = await product('Ride', { name: 'Bike' });
  const body = { service: String(bike._id), pickup: BANDRA, drop: AIRPORT };
  const rides = [await a.post('/api/bookings/ride', body), await b.post('/api/bookings/ride', body)];
  const taken = await Promise.all(rides.map((r) => captain.post(`/api/captain/jobs/${r.body._id}/accept`)));
  assert.deepEqual(taken.map((r) => r.status).sort(), [200, 409]);
});

test('when a captain is suspended, their customer is not left stuck', async () => {
  const [captain, rider, admin] = [await person('captain'), await person(), await person('admin')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const bike = await product('Ride', { name: 'Bike' });
  const { body } = await rider.post('/api/bookings/ride', { service: String(bike._id), pickup: BANDRA, drop: AIRPORT });
  await captain.post(`/api/captain/jobs/${body._id}/accept`);
  await captain.post(`/api/captain/jobs/${body._id}/advance`);
  assert.equal((await admin.patch(`/api/admin/users/${captain.id}`, { status: 'suspended' })).status, 200);
  const ride = await Booking.findById(body._id).lean();
  assert.equal(ride.status, 'Pending');
  assert.equal(ride.captain, undefined);
  assert.equal((await rider.post(`/api/bookings/${body._id}/cancel`)).status, 200);
});

test('a captain cannot hold two visits less than two hours apart, even with two quick taps', async () => {
  const [captain, user, other] = [await person('captain'), await person(), await person()];
  await captain.put('/api/captain/duty', { onDuty: true });
  const service = String((await product('HomeService'))._id);
  const at = async (hours, who = user) => (await who.post('/api/bookings/home-service', { service, scheduledFor: new Date(Date.parse(noonInIndia(9)) + hours * 3_600_000).toISOString(), address: '4 Carter Road, Bandra' })).body._id;
  const [noon, same, one, two] = [await at(0), await at(0), await at(1, other), await at(2, other)];
  const accept = (id) => captain.post(`/api/captain/jobs/${id}/accept`);
  assert.deepEqual((await Promise.all([accept(noon), accept(same)])).map((r) => r.status).sort(), [200, 409]);
  const refused = await accept(one);
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /within two hours/);
  assert.equal((await accept(two)).status, 200);
  const held = String((await Booking.findOne({ captain: captain.id, _id: { $in: [noon, same] } }))._id);
  await user.post(`/api/bookings/${held}/cancel`);
  assert.match((await captain.get('/api/notices')).body.notices[0].text, /was cancelled by the customer/);
  assert.equal((await accept(held === noon ? same : noon)).status, 200, 'cancelling frees the hour');
});

test('a visit nobody took in time says so, and does not stop someone leaving', async () => {
  const user = await person();
  const { body } = await user.post('/api/bookings/home-service', { service: String((await product('HomeService'))._id), scheduledFor: noonInIndia(3), address: '4 Carter Road, Bandra' });
  await Booking.updateOne({ _id: body._id }, { scheduledFor: new Date(Date.now() - 60_000) });
  assert.equal((await user.get(`/api/bookings/${body._id}`)).body.status, 'Missed');
  assert.equal((await user.post('/api/auth/delete', { password: PASSWORD })).status, 204);
});

test('a visit for another day does not hold a captain on duty, and a past visit is not offered', async () => {
  const [captain, user] = [await person('captain'), await person()];
  await captain.put('/api/captain/duty', { onDuty: true });
  const service = await product('HomeService');
  const visit = { service: String(service._id), scheduledFor: noonInIndia(5), address: '4 Carter Road, Bandra' };
  const [later, old] = [await user.post('/api/bookings/home-service', visit), await user.post('/api/bookings/home-service', visit)];
  await Booking.updateOne({ _id: old.body._id }, { scheduledFor: new Date(Date.now() - 86_400_000) });
  const { open } = (await captain.get('/api/captain/jobs')).body;
  assert.ok(open.some((job) => job._id === later.body._id));
  assert.ok(!open.some((job) => job._id === old.body._id));
  assert.equal((await captain.post(`/api/captain/jobs/${old.body._id}/accept`)).status, 409);
  assert.equal((await captain.post(`/api/captain/jobs/${later.body._id}/accept`)).status, 200);
  assert.equal((await captain.put('/api/captain/duty', { onDuty: false })).status, 200);
});
