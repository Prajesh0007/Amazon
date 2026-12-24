const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop, person, product, approveListings, PASSWORD } = require('./helpers');
const Booking = require('../models/Booking');
const Business = require('../models/Business');
const Dose = require('../models/Dose');
const Product = require('../models/Product');
const Table = require('../models/Table');
const TableHour = require('../models/TableHour');

before(start);
after(stop);

const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
const BANDRA = { address: 'Bandra station', lat: 19.0544, lng: 72.8406 };
const DADAR = { address: 'Dadar station', lat: 19.0186, lng: 72.8425 };
const AIRPORT = { address: 'Airport, Terminal 2', lat: 19.0974, lng: 72.8745 };

test('a cheaper medicine is offered only when a pharmacist has checked both', async () => {
  const [user, chemist] = [await person(), await person('pharmacist')];
  const [dear, cheap] = await Promise.all(['Paracetamol 500 mg, 15 tablets', 'Nirog paracetamol 500 mg, 10 tablets'].map((name) => Product.findOne({ name }).lean()));
  assert.deepEqual([dear.salt, dear.units, cheap.salt, cheap.units], ['paracetamol 500 mg tablets', 15, 'paracetamol 500 mg tablets', 10]);
  const offered = async (id = dear._id) => (await request(app).get(`/api/products/${id}/cheaper`)).body;
  const tick = (who, id, checked) => who.put(`/api/prescriptions/ingredients/${id}`, { checked });
  assert.equal((await tick(user, dear._id, true)).status, 403);
  await tick(chemist, dear._id, true);
  assert.deepEqual(await offered(), [], 'one is not enough');
  await tick(chemist, cheap._id, true);
  const [other] = await offered();
  assert.deepEqual([other._id, other.saves], [String(cheap._id), Math.round((1 - cheap.price / 10 / (dear.price / 15)) * 100)]);
  assert.deepEqual(await offered(cheap._id), [], 'never a dearer one');
  await Product.updateOne({ _id: cheap._id }, { stock: 0 });
  assert.deepEqual(await offered(), [], 'never a sold-out one');
  await Product.updateOne({ _id: cheap._id }, { stock: 9 });
  await tick(chemist, cheap._id, false);
  assert.deepEqual(await offered(), []);
  const lozenge = await Product.findOne({ name: 'Antacid tablets, 10 pack' }).lean();
  assert.equal(lozenge.salt, undefined, 'no strength, so nothing to compare');
});

test('someone keeps a checklist and prescriptions for their family', async () => {
  const [user, other, chemist] = [await person(), await person(), await person('pharmacist')];
  const { family } = (await user.post('/api/auth/family', { name: 'Aai' })).body.user;
  const who = family[0]._id;
  assert.equal((await other.post('/api/doses', { who, name: 'Vitamin D', times: ['morning'] })).status, 400, 'not their family');
  assert.equal((await user.post('/api/doses', { who, name: 'Vitamin D', times: ['morning'] })).status, 201);
  await user.post('/api/doses', { name: 'Iron', times: ['night'] });
  assert.deepEqual((await user.get('/api/doses')).body.map((dose) => [dose.name, dose.who]), [['Vitamin D', who], ['Iron', null]]);
  const send = (from) => from.post(`/api/prescriptions?who=${who}`).set('Content-Type', 'image/png').send(PNG);
  assert.equal((await send(other)).status, 400);
  const sent = (await send(user)).body;
  const seen = (await chemist.get('/api/prescriptions/waiting')).body.find((item) => item._id === sent._id);
  assert.deepEqual([seen.patient, 'family' in seen.user], ['Aai', false]);
  assert.equal((await user.del(`/api/auth/family/${who}`)).body.user.family.length, 0);
  assert.equal(await Dose.countDocuments({ user: user.id }), 1, 'their checklist goes too');
});

test('a guest and their host can write to each other, and nobody else can read it', async () => {
  const [host, guest, stranger] = [await person('seller'), await person(), await person()];
  const { body: place } = await host.post('/api/seller/products', { name: 'Fig tree house', description: 'A quiet house with a garden.', price: 2000, category: 'Villas', serviceType: 'Stay', images: ['https://images.example.com/a.jpg'], stock: 1, place: 'Alibaug', maxGuests: 2, at: { lat: 18.64, lng: 72.87 } });
  await approveListings();
  assert.deepEqual((await request(app).get('/api/products?serviceType=Stay&keyword=Fig tree')).body.products[0].at, { lat: 18.64, lng: 72.87 });
  const { body: stay } = await guest.post('/api/bookings/stay', { service: place._id, checkIn: day(5), checkOut: day(6), guests: 1 });
  const url = `/api/bookings/${stay._id}/messages`;
  const mine = (await guest.get('/api/bookings')).body[0];
  assert.deepEqual([mine.hasHost, 'seller' in mine.arrival], [true, false]);
  assert.equal((await guest.post(url, { text: 'Is there parking?' })).status, 201);
  assert.equal((await host.post(url, { text: 'Yes, for one car.' })).status, 201);
  assert.match((await host.get('/api/notices')).body.notices[0].text, /wrote about Fig tree house/);
  assert.equal((await stranger.get(url)).status, 404);
  assert.equal((await stranger.post(url, { text: 'Hello' })).status, 404);
  const { side, messages } = (await host.get(url)).body;
  assert.deepEqual([side, messages.map((message) => [message.from, message.text])], ['host', [['guest', 'Is there parking?'], ['host', 'Yes, for one car.']]]);
  assert.equal(JSON.stringify(messages).includes(guest.id), false);
  await guest.post(`/api/bookings/${stay._id}/cancel`);
  assert.equal((await guest.post(url, { text: 'One more thing' })).status, 409);
  const towns = await product('Stay');
  const { body: other } = await guest.post('/api/bookings/stay', { service: towns._id, checkIn: day(8), checkOut: day(9), guests: 1 });
  assert.equal((await guest.post(`/api/bookings/${other._id}/messages`, { text: 'Hello there' })).status, 409, 'the town has a help desk instead');
});

test('stops make a ride longer, and a vehicle can be kept by the hour', async () => {
  const [rider, captain] = [await person(), await person('captain')];
  const auto = await Product.findOne({ serviceType: 'Ride', category: 'Auto' }).lean();
  const quote = async (trip) => (await request(app).post('/api/bookings/ride-quote').send(trip)).body;
  const [direct, stopping] = [await quote({ pickup: BANDRA, drop: AIRPORT }), await quote({ pickup: BANDRA, stops: [DADAR], drop: AIRPORT })];
  assert.ok(stopping.distanceKm > direct.distanceKm + 5);
  assert.equal((await request(app).post('/api/bookings/ride-quote').send({ pickup: BANDRA })).status, 400);
  assert.equal((await request(app).post('/api/bookings/ride-quote').send({ pickup: BANDRA, stops: [BANDRA], drop: AIRPORT })).status, 400);
  assert.equal((await request(app).post('/api/bookings/ride-quote').send({ pickup: BANDRA, rentHours: 9 })).status, 400);
  const fare = (answer) => answer.options.find((option) => option.category === 'Auto').fare;
  const { body: ride } = await rider.post('/api/bookings/ride', { service: auto._id, pickup: BANDRA, stops: [DADAR], drop: AIRPORT });
  assert.deepEqual([ride.totalPrice, ride.stops.map((stop) => stop.address)], [fare(stopping), ['Dadar station']]);
  await captain.put('/api/captain/duty', { onDuty: true });
  assert.deepEqual((await captain.get('/api/captain/jobs')).body.open.find((job) => job._id === ride._id).stops, ['Dadar station']);
  await rider.post(`/api/bookings/${ride._id}/cancel`);

  const { body: rental } = await rider.post('/api/bookings/ride', { service: auto._id, pickup: BANDRA, rentHours: 3 });
  assert.deepEqual([rental.rentHours, rental.distanceKm, rental.totalPrice], [3, 30, auto.price + auto.perKm * 30]);
  const job = `/api/captain/jobs/${rental._id}`;
  await captain.post(`${job}/accept`);
  await captain.post(`${job}/advance`);
  await captain.post(`${job}/advance`, { pin: rental.pin });
  assert.equal((await captain.post(`${job}/extras`, { what: 'Eight more kilometres', price: 96 })).status, 201, 'more than was agreed is asked for');
});

test('a rental booked for later keeps its captain free for all of its hours', async () => {
  const [a, b, captain] = [await person(), await person(), await person('captain')];
  await captain.put('/api/captain/duty', { onDuty: true });
  const service = String((await product('Ride'))._id);
  const at = (hour) => `${day(2)}T${String(hour).padStart(2, '0')}:00:00Z`;
  const { body: rental } = await a.post('/api/bookings/ride', { service, pickup: BANDRA, rentHours: 5, scheduledFor: at(4) });
  const { body: ride } = await b.post('/api/bookings/ride', { service, pickup: BANDRA, drop: AIRPORT, scheduledFor: at(8) });
  assert.equal((await captain.post(`/api/captain/jobs/${rental._id}/accept`)).status, 200);
  assert.equal((await captain.post(`/api/captain/jobs/${ride._id}/accept`)).status, 409);
});

test('a listed part cannot cost more, and a guaranteed job is done again once for nothing', async () => {
  const [user, worker, other] = [await person(), await person('captain'), await person('captain')];
  const tap = await Product.findOne({ name: 'Tap and mixer repair' }).lean();
  assert.equal(tap.guaranteeDays, 30);
  assert.ok((await request(app).get('/api/bookings/parts?skill=Plumbing')).body.some((part) => part.name === 'Tap cartridge' && part.price === 280));
  await Promise.all([worker, other].map((one) => one.put('/api/captain/duty', { onDuty: true })));
  const { body: visit } = await user.post('/api/bookings/home-service', { service: tap._id, scheduledFor: `${day(2)}T06:30:00Z`, address: '4 Carter Road, Bandra' });
  const job = `/api/captain/jobs/${visit._id}`;
  await worker.post(`${job}/accept`);
  await worker.post(`${job}/advance`);
  await worker.post(`${job}/advance`, { pin: visit.pin });
  const ask = (what, price) => worker.post(`${job}/extras`, { what, price });
  assert.equal((await ask('tap cartridge', 900)).status, 400);
  assert.equal((await ask('Tap cartridge', 280)).body.extras[0].listed, true);
  const { extras } = (await ask('Opening the wall', 500)).body;
  assert.equal(extras[1].listed, false);
  for (const extra of extras) await user.post(`/api/bookings/${visit._id}/extras/${extra._id}`, { agree: false });
  const redo = (when = 4, who = user) => who.post(`/api/bookings/${visit._id}/redo`, { scheduledFor: `${day(when)}T06:30:00Z`, problem: 'It drips again' });
  assert.equal((await redo()).status, 404, 'not before it is finished');
  await worker.post(`${job}/advance`);
  assert.equal((await redo(4, await person())).status, 404);
  const both = await Promise.all([redo(), redo(5)]);
  assert.deepEqual(both.map((answer) => answer.status).sort(), [201, 409], 'once');
  const again = both.find((answer) => answer.status === 201).body;
  assert.equal(again.totalPrice, 0);
  await Booking.collection.updateOne({ _id: new Booking.base.Types.ObjectId(again._id) }, { $set: { createdAt: new Date(Date.now() - 3 * 3_600_000) } });
  const sees = async (who) => (await who.get('/api/captain/jobs')).body.open.some((open) => open._id === again._id);
  assert.deepEqual([await sees(worker), await sees(other)], [true, false], 'it stays with whoever did the job');
  assert.equal((await user.post(`/api/bookings/${again._id}/redo`, { scheduledFor: `${day(6)}T06:30:00Z`, problem: 'It drips again' })).status, 404);
  // Nobody came: the guarantee is not used up. When it ends, it ends.
  await Booking.updateOne({ _id: again._id }, { scheduledFor: new Date(Date.now() - 60_000) });
  assert.equal((await redo(6)).status, 201);
  await Booking.updateMany({ redoOf: visit._id }, { status: 'Cancelled' });
  await Booking.updateOne({ _id: visit._id }, { completedAt: new Date(Date.now() - 31 * 86_400_000) });
  assert.equal((await redo(7)).status, 409);
});

test('seats at a table run out, come back, and are never sold twice', async () => {
  const [a, b, admin] = [await person(), await person(), await person('admin')];
  const kitchen = await Business.findOne({ name: 'Dockyard Kitchen' }).lean();
  const at = (await request(app).get(`/api/tables?kitchen=${kitchen._id}&day=${day(1)}`)).body[3].at;
  const book = (who, guests, extra = {}) => who.post('/api/tables', { kitchen: String(kitchen._id), at, guests, phone: '9820011223', ...extra });
  assert.equal((await book(a, 11)).status, 400);
  assert.equal((await book(a, 2, { at: new Date(Date.parse(at) + 60_000).toISOString() })).status, 400, 'only the times shown');
  assert.equal((await book(a, 2, { phone: '123' })).status, 400);
  const many = await Promise.all([a, b, await person(), await person()].map((who) => book(who, 8)));
  assert.deepEqual(many.map((answer) => answer.status).sort(), [201, 201, 201, 409], '24 seats, eight at a time');
  const left = async () => (await request(app).get(`/api/tables?kitchen=${kitchen._id}&day=${day(1)}`)).body[3].left;
  assert.equal(await left(), 0);
  const kept = many.find((answer) => answer.status === 201).body;
  const owner = kept.user === a.id ? a : kept.user === b.id ? b : null;
  assert.ok(owner);
  assert.equal((await admin.post(`/api/tables/${kept._id}/cancel`)).status, 409, 'only their own');
  const twice = await Promise.all([1, 2].map(() => owner.post(`/api/tables/${kept._id}/cancel`)));
  assert.deepEqual(twice.map((answer) => answer.status).sort(), [204, 409]);
  assert.equal(await left(), 8);
  assert.equal((await owner.get('/api/tables/all')).status, 403);
  assert.equal((await admin.get('/api/tables/all')).body.length, 2);
  // Someone who leaves the site leaves their seats too.
  const guest = await person();
  await book(guest, 8);
  assert.equal((await guest.post('/api/auth/delete', { password: PASSWORD })).status, 204);
  assert.deepEqual([await left(), await Table.countDocuments({ user: guest.id }), await TableHour.countDocuments({ taken: { $lt: 0 } })], [8, 0, 0]);
});

test('dishes can be found by calories and protein', async () => {
  const list = async (query) => (await request(app).get(`/api/products?serviceType=Food&limit=48&${query}`)).body.products;
  const [light, filling, both] = [await list('light=1'), await list('filling=1'), await list('light=1&filling=1')];
  assert.ok(light.length && light.every((dish) => dish.kcal <= 500));
  assert.ok(filling.length && filling.every((dish) => dish.protein >= 20));
  assert.ok(both.length < light.length);
});
