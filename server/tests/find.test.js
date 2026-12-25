/** Finding food through restaurants, and any address for a ride. */
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, start, stop } = require('./helpers');

before(start);
after(stop);
const real = global.fetch;
afterEach(() => { global.fetch = real; });
const places = async (query) => (await request(app).get('/api/products/restaurants').query(query)).body;

test('a dish brings up the restaurants that cook it, with the dish on the card', async () => {
  const all = await places({});
  assert.ok(all.length >= 2);
  const dosa = await places({ keyword: 'dosa' });
  assert.deepEqual(dosa.map((place) => place.name), ['Matunga Mess']);
  assert.ok(dosa[0].dishes.every((dish) => /dosa/i.test(`${dish.name} ${dish.category} ${dish.description}`)));
  assert.equal((await places({ keyword: 'dosas' })).length, 1, 'more than one is the same dish');
  assert.deepEqual((await places({ keyword: 'matunga' })).map((place) => place.name), ['Matunga Mess'], 'a name works too');
  assert.deepEqual(await places({ keyword: 'spaceship' }), []);
  assert.ok((await places({ veg: 1 })).every((place) => place.dishes.every((dish) => dish.isVeg)));
  assert.ok(!JSON.stringify(all).includes('"owner"'), 'who owns it stays private');
});

test('dishes are not listed among other things', async () => {
  const { products } = (await request(app).get('/api/products?limit=48')).body;
  assert.ok(products.length && products.every((one) => one.serviceType !== 'Food'));
  assert.deepEqual((await request(app).get('/api/products?keyword=dosa')).body.products, []);
  const search = (await request(app).post('/api/ai/search').send({ query: 'veg dinner under 300' })).body;
  assert.deepEqual(search.products, []);
  assert.ok(search.restaurants.length);
  const chat = (await request(app).post('/api/ai/chat').send({ message: 'masala dosa' })).body;
  assert.match(chat.reply, /Matunga Mess/);
  assert.match(chat.link.to, /^\/food-hub\?find=/);
});

test('any address can be found, only places in India come back, and a broken map service is said plainly', async () => {
  const row = (properties, coordinates) => ({ properties: { countrycode: 'IN', ...properties }, geometry: { type: 'Point', coordinates } });
  let asked;
  global.fetch = async (url) => { asked = String(url); return { ok: true, json: async () => ({ features: [row({ name: 'Phoenix Market City', street: 'LBS Marg', city: 'Mumbai' }, [72.8892153, 19.0862777]), row({ name: 'Phoenix', countrycode: 'US' }, [-112, 33])] }) }; };
  const found = await request(app).get('/api/bookings/places').query({ q: 'Phoenix mall & co', lat: 19.123456, lng: 72.8 });
  assert.deepEqual(found.body, [{ address: 'Phoenix Market City, LBS Marg, Mumbai', lat: 19.08628, lng: 72.88922 }]);
  assert.match(asked, /q=phoenix\+mall\+%26\+co&lat=19\.1&/, 'the search is sent safely, with only a rough location');
  global.fetch = async () => { throw new Error('down'); };
  assert.equal((await request(app).get('/api/bookings/places').query({ q: 'somewhere else' })).status, 503);
  assert.deepEqual((await request(app).get('/api/bookings/place-name').query({ lat: 19.2, lng: 72.9 })).body, { address: null });
  assert.equal((await request(app).get('/api/bookings/places').query({ q: 'a' })).status, 400);
});
