/** Delivery partners: live orders, who may take them, the PIN at the door and what they are paid. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, person, product, orderBody } = require('./helpers');
const Booking = require('../models/Booking');
const Captain = require('../models/Captain');
const Order = require('../models/Order');

before(start);
after(stop);

let admin;
const partner = async (skills) => {
  const one = await person('captain');
  await Captain.updateOne({ user: one.id }, { $set: { skills, onDuty: true } });
  return one;
};
const buy = async (buyer, item, extra) => {
  const made = await buyer.post('/api/orders', orderBody([{ product: String(item._id), qty: 1, ...(item.choices?.length && { choice: item.choices.map(({ values }) => values[0]).join(', ') }) }], extra));
  assert.equal(made.status, 201, JSON.stringify(made.body));
  return made.body;
};
const desk = async (one) => (await one.get('/api/deliveries')).body;
const move = (id, status) => admin.patch(`/api/orders/${id}/status`, { status });

test('partners see live orders of their own kind, without the address, and only on duty', async () => {
  admin = await person('admin');
  const buyer = await person();
  const [milk, shoes] = [await buy(buyer, await product('Grocery')), await buy(buyer, await product('Shopping'))];
  const rider = await partner(['Grocery delivery']);
  const { open } = await desk(rider);
  assert.ok(open.some((order) => order._id === milk._id) && !open.some((order) => order._id === shoes._id));
  assert.ok(!JSON.stringify(open).includes(milk.shippingAddress.address) && !JSON.stringify(open).includes(milk.phone), 'nothing personal before accepting');
  await Captain.updateOne({ user: rider.id }, { $set: { onDuty: false } });
  assert.deepEqual((await desk(rider)).open, []);
  assert.equal((await rider.post(`/api/deliveries/${milk._id}/accept`)).status, 409);
  assert.equal((await buyer.get('/api/deliveries')).status, 403);
});

test('five partners press accept together and one gets the order; the PIN closes it and the pay is right', async () => {
  const buyer = await person();
  const order = await buy(buyer, await product('Grocery'), { tip: 20 });
  const riders = await Promise.all(Array.from({ length: 5 }, () => partner(['Grocery delivery'])));
  const tries = await Promise.all(riders.map((rider) => rider.post(`/api/deliveries/${order._id}/accept`)));
  assert.deepEqual(tries.map(({ status }) => status).sort(), [204, 409, 409, 409, 409]);
  const rider = riders[tries.findIndex(({ status }) => status === 204)];
  const other = riders.find((one) => one !== rider);
  assert.equal((await desk(rider)).mine[0].to.includes(order.shippingAddress.address), true, 'now they see the door');
  assert.equal((await rider.post(`/api/deliveries/${order._id}/collect`)).status, 409, 'not packed yet');
  await move(order._id, 'Packed');
  assert.equal((await other.post(`/api/deliveries/${order._id}/collect`)).status, 404);
  assert.equal((await rider.post(`/api/deliveries/${order._id}/collect`)).status, 204);
  assert.equal((await rider.put(`/api/orders/${order._id}/location`, { lat: 19.05, lng: 72.84 })).status, 204);
  assert.equal((await other.put(`/api/orders/${order._id}/location`, { lat: 19.05, lng: 72.84 })).status, 404);
  const seen = (await buyer.get(`/api/orders/${order._id}`)).body;
  assert.equal(seen.bringer.name, 'captain');
  assert.equal((await rider.post(`/api/deliveries/${order._id}/deliver`, { pin: seen.pin === '0000' ? '1111' : '0000' })).status, 400);
  const done = await rider.post(`/api/deliveries/${order._id}/deliver`, { pin: seen.pin });
  assert.deepEqual(done.body, { pay: 60, collect: seen.totalPrice });
  const [week] = (await rider.get('/api/captain/payouts')).body;
  assert.equal(week.amount, 60 - seen.totalPrice, 'they keep their pay and hand over the rest of the cash');
  assert.equal((await rider.post(`/api/deliveries/${order._id}/deliver`, { pin: seen.pin })).status, 409, 'once only');
});

test('three at most, giving one back frees it, and a suspended partner leaves nothing stuck', async () => {
  const buyers = await Promise.all([person(), person(), person(), person()]);
  const milk = await product('Grocery');
  const orders = await Promise.all(buyers.map((buyer) => buy(buyer, milk)));
  const rider = await partner(['Grocery delivery']);
  const tries = await Promise.all(orders.map((order) => rider.post(`/api/deliveries/${order._id}/accept`)));
  assert.equal(tries.filter(({ status }) => status === 204).length, 3);
  const held = orders.filter((_, i) => tries[i].status === 204);
  assert.equal((await rider.post(`/api/deliveries/${held[0]._id}/release`)).status, 204);
  assert.equal((await Order.findById(held[0]._id)).courier, undefined);
  assert.equal((await admin.patch(`/api/admin/users/${rider.id}`, { status: 'suspended' })).status, 200);
  assert.equal(await Order.countDocuments({ courier: rider.id, status: 'Placed' }), 0);
});

test('each service has its own admin page, and stock is only changed from the number that was seen', async () => {
  const milk = await product('Grocery');
  const page = (await admin.get('/api/admin/service/Grocery')).body;
  assert.ok(page.count > 0 && page.revenue > 0 && page.items.every((item) => item.stock >= 0) && page.partners.length > 0);
  assert.equal((await (await person()).get('/api/admin/service/Grocery')).status, 403);
  assert.ok((await admin.get('/api/admin/service/Ride')).body.items.length === 6);
  assert.equal((await admin.patch(`/api/admin/items/${milk._id}`, { stock: 90, stockWas: milk.stock + 1 })).status, 409);
  assert.equal((await admin.patch(`/api/admin/items/${milk._id}`, { stock: 90, stockWas: milk.stock, price: milk.price + 5 })).body.stock, 90);
  const orders = (await admin.get('/api/orders?service=Shopping')).body.orders;
  assert.ok(orders.length && orders.every((order) => order.orderItems.some((line) => line.serviceType === 'Shopping')));
});

test('a partner meets guests with the keys, on the day, with their PIN', async () => {
  const guest = await person();
  const stay = await product('Stay');
  const day = (n) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
  const booked = await guest.post('/api/bookings/stay', { service: String(stay._id), checkIn: day(1), checkOut: day(2), guests: 1 });
  assert.equal(booked.status, 201, JSON.stringify(booked.body));
  const id = booked.body._id;
  const helper = await partner(['Stay welcome']);
  assert.equal((await (await partner(['Ride'])).post(`/api/deliveries/stays/${id}/accept`)).status, 403);
  assert.ok((await desk(helper)).openStays.some((row) => row._id === id && !row.phone && !row.guest));
  assert.equal((await helper.post(`/api/deliveries/stays/${id}/accept`)).status, 204);
  const { pin } = await Booking.findById(id).lean();
  assert.equal((await helper.post(`/api/deliveries/stays/${id}/done`, { pin })).status, 409, 'not before they arrive');
  await Booking.updateOne({ _id: id }, { $set: { 'dates.checkIn': new Date(`${day(0)}T00:00:00Z`) } });
  assert.equal((await helper.post(`/api/deliveries/stays/${id}/done`, { pin })).body.pay, 100);
  assert.equal((await helper.get('/api/captain/payouts')).body[0].amount, 100);
});
