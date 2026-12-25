/**
 * Finds any address in India, from OpenStreetMap through the free Photon service. The browser
 * asks this server instead of Photon, so nobody's network address or account leaves with the search.
 */
const HOST = process.env.PLACES_URL || 'https://photon.komoot.io';
const KEEP = 300;
const seen = new Map(); // shortcut: remembered by each server copy on its own. Share it in MongoDB if Photon starts refusing us.

const nameOf = ({ name, housenumber, street, locality, district, city, county, state }) =>
  [...new Set([name, [housenumber, street].filter(Boolean).join(' '), locality, district, city || county, state].filter(Boolean))].slice(0, 4).join(', ').slice(0, 160);

async function ask(path) {
  if (seen.has(path)) return seen.get(path);
  const response = await fetch(HOST + path, { signal: AbortSignal.timeout(5000), headers: { 'user-agent': 'town-rides' } });
  if (!response.ok) throw new Error(`Photon answered ${response.status}`);
  const places = ((await response.json()).features || [])
    .filter(({ properties, geometry }) => properties.countrycode === 'IN' && geometry?.type === 'Point')
    .map(({ properties, geometry: { coordinates: [lng, lat] } }) => ({ address: nameOf(properties), city: properties.city || properties.county || properties.state || '', postalCode: /^[1-9]\d{5}$/.test(properties.postcode) ? properties.postcode : '', lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) }))
    .filter(({ address, lat, lng }) => address.length > 1 && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98);
  if (seen.size >= KEEP) seen.delete(seen.keys().next().value);
  seen.set(path, places);
  return places;
}

/** Up to six places, the ones close to where the person already is first. */
const search = async (words, near) => {
  const found = await ask(`/api/?${new URLSearchParams({ q: words.toLowerCase(), lat: near.lat.toFixed(1), lon: near.lng.toFixed(1), limit: 8, lang: 'en' })}`);
  return found.map(({ address, lat, lng }) => ({ address, lat, lng })).filter((place, i, all) => all.findIndex((other) => other.address === place.address) === i).slice(0, 6);
};
/** What a spot on the map is called. */
const nameAt = async ({ lat, lng }) => (await ask(`/reverse?${new URLSearchParams({ lat: lat.toFixed(4), lon: lng.toFixed(4), limit: 1, lang: 'en' })}`))[0] || null;

module.exports = { search, nameAt };
