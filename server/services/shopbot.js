/**
 * Turns a sentence like "veg food under 300" into catalogue filters, without a language model.
 * This is what makes ShopBot and smart search work on a host where no model is running.
 */
const SERVICE_WORDS = [
  ['Food', /\b(food|eat|hungry|dinner|lunch|breakfast|meal|restaurant|dish)\b/],
  ['Grocery', /\b(grocer(y|ies)|fruits?|vegetables?|veggies|dairy|staples)\b/],
  ['Pharmacy', /\b(pharmacy|medicines?|health|tablets?|vitamins?|wellness)\b/],
  ['Stay', /\b(stay|hotels?|rooms?|villas?|resorts?|cabins?|holiday|trip|getaway)\b/],
  ['HomeService', /\b(plumb(er|ing)|electrician|clean(er|ing)|repairs?|salon|haircut|massage|carpenter|painter)\b/],
  ['Shopping', /\b(gifts?|gadgets?|electronics|fashion|clothes|laptops?|phones?|headphones?|shoes|workspace|desk)\b/],
];

// Some words describe what people want but never appear in a product name.
const SYNONYMS = { shoes: 'shoes', electrician: 'electrical', plumber: 'plumbing', cleaner: 'cleaning', hotel: '', hotels: '', gift: '', gifts: '', workspace: 'desk', phone: 'smartphone', phones: 'smartphone', laptops: 'laptop', veggies: 'vegetables' };

const STOP_WORDS = new Set(
  ('a an and any anything are around at best book buy can cheap cheapest could deal deals eat find food for from get give good groceries grocery have help hungry i in is it item items less looking me meal ' +
    'more most my need nice of on or order please premium rated recommend rs show some something stay suggest than that the to top trip under upto up want what where which with within below above over ' +
    'you inr rupees setup only veg vegetarian budget tonight today health pharmacy medicine medicines getaway holiday gadgets restaurant dish rating highly').split(' '),
);

const toNumber = (digits, thousand) => Number(digits.replace(/,/g, '')) * (thousand ? 1000 : 1);

function parseQuery(input) {
  const text = String(input || '').toLowerCase().slice(0, 300);
  const amount = '(?:₹|rs\\.?|inr)?\\s*(\\d[\\d,]{0,9})\\s*(k\\b)?';
  const max = text.match(new RegExp(`(?:under|below|less than|up ?to|within|max(?:imum)?)\\s*${amount}`));
  const min = text.match(new RegExp(`(?:over|above|more than|at least|min(?:imum)?)\\s*${amount}`));

  const filters = {};
  if (max) filters.maxPrice = toNumber(max[1], max[2]);
  if (min) filters.minPrice = toNumber(min[1], min[2]);
  if (/\bveg(etarian)?\b/.test(text) && !/\bnon[- ]?veg/.test(text)) {
    filters.veg = true;
    filters.serviceType = 'Food';
  }
  if (!filters.serviceType) filters.serviceType = SERVICE_WORDS.find(([, pattern]) => pattern.test(text))?.[0];
  if (/\b(cheap(est)?|lowest|budget)\b/.test(text)) filters.sort = 'price-low';
  else if (/\b(best|top|highly) ?-?rated\b|\brating\b/.test(text)) filters.sort = 'rating';

  const keyword = text
    .replace(max?.[0] || '', ' ')
    .replace(min?.[0] || '', ' ')
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .split(/\s+/)
    .map((word) => SYNONYMS[word] ?? word)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .slice(0, 4)
    .join(' ');
  if (keyword) filters.keyword = keyword;
  return filters;
}

/** Things people ask that are answered by a page, not by a product. */
const PAGES = [
  [/\b(my|track|where).{0,20}\b(orders?|package|parcel|deliver)/, { reply: 'Your orders and their current status are on the orders page.', link: { to: '/orders', label: 'See my orders' } }],
  [/\b(cancel|refund|return)/, { reply: 'You can cancel an order until it goes out for delivery. Open it on the orders page and choose Cancel order.', link: { to: '/orders', label: 'See my orders' } }],
  [/\b(cart|basket|checkout)\b/, { reply: 'Here is your cart.', link: { to: '/cart', label: 'Open cart' } }],
  [/\b(ride|cab|taxi|auto|rickshaw|drop me)\b/, { reply: 'Choose a pickup and a drop-off, and you will see the fare for every vehicle.', link: { to: '/ride-hub', label: 'Book a ride' } }],
  [/\b(delivery|shipping) (fee|charge|cost)|how much.{0,20}deliver/, { reply: 'Delivery is ₹150, and free when your items come to ₹1,000 or more.' }],
  [/\b(pay|payment|upi|card)\b/, { reply: 'You pay in cash when your order arrives. Online payment is not available yet.' }],
];

const findPage = (input) => PAGES.find(([pattern]) => pattern.test(String(input).toLowerCase()))?.[1];

module.exports = { parseQuery, findPage };
