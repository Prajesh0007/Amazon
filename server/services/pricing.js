/** Every amount the app charges is worked out here, from prices in the database. */
const FREE_DELIVERY_FROM = 1000;
const DELIVERY_FEE = 150;
const MAX_TIP = 500;
const CAPTAIN_SHARE = 0.8;
const GIFT_FEE = 40;

// shortcut: the main GST rates since 22 September 2025, by shop and category. An accountant should set them per item before real sales.
const taxRate = ({ serviceType, category, price }) => {
  if (['Fruits', 'Vegetables'].includes(category)) return 0;
  if (['Food', 'Grocery'].includes(serviceType) || category === 'Medicine') return 0.05;
  if (serviceType === 'Stay') return price <= 7500 ? 0.05 : 0.18;
  return category === 'Fashion' && price <= 2500 ? 0.05 : 0.18;
};

const { rush } = require('./demand');

const PER_KM = 12;
const IST = 5.5 * 3_600_000;
const dayNumber = () => Math.floor((Date.now() + IST) / 86_400_000);
const DEAL_SHOPS = ['Shopping', 'Grocery'];
const deals = { on: true }; // Tests turn them off, or which item is cheaper would depend on the day they run.
/** Every day at midnight a different handful of the town's own items is 15% off. Sellers' items are left alone. */
const isDeal = ({ _id, serviceType, seller }) => deals.on && DEAL_SHOPS.includes(serviceType) && !seller && (parseInt(String(_id).slice(-5), 16) + dayNumber() * 7) % 9 === 0;
/** The product as it is sold right now. */
const priced = (product) => {
  if (product?.serviceType === 'Stay') return { ...product, taxRate: taxRate(product) };
  if (!product) return product;
  if (!isDeal(product)) {
    const now = rush(product);
    if (!now) return product;
    const times = 1 + now.percent / 100;
    return { ...product, price: Math.round(product.price * times), usual: product.price, rush: now, ...(product.serviceType === 'Ride' && { perKm: (product.perKm || PER_KM) * times }) };
  }
  const off = (amount) => Math.round(amount * 0.85);
  const choices = product.choices?.map((choice) => (choice.add ? { ...choice, add: choice.add.map(off) } : choice));
  return { ...product, was: product.price, price: off(product.price), ...(choices && { choices }), dealEnds: new Date((dayNumber() + 1) * 86_400_000 - IST) };
};

/** What "Large, Extra hot" adds to the price. */
const choiceExtra = ({ choices = [] }, choice) => {
  const picked = choice.split(', ');
  return choices.reduce((sum, { values, add }, i) => sum + (add?.[values.indexOf(picked[i])] || 0), 0);
};

/** Minutes from "25 mins", "2 to 4 days" or whatever a seller wrote. The last number counts. */
const minutesIn = (text = '') => {
  const number = Number(text.match(/\d+(?=\D*$)/)?.[0] || 1);
  return number * (/min/i.test(text) ? 1 : /hour|hr/i.test(text) ? 60 : 1440);
};

/** Points pay for at most half of the items. */
const pointsFor = (itemsPrice, discount, balance) => Math.max(0, Math.min(balance, Math.floor((itemsPrice - discount) / 2)));
const pointsEarned = (amount) => Math.floor(amount / 50);

/** Adds each line's tax, after its share of the offer. */
const withTax = (lines, discount = 0) => {
  const sum = lines.reduce((all, line) => all + line.price * line.qty, 0);
  return lines.map((line) => ({ ...line, tax: Math.round(line.price * line.qty * (1 - discount / sum) * line.rate) }));
};

const orderTotals = (lines, { tip = 0, discount = 0, gift = false, points = 0 } = {}) => {
  const itemsPrice = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const shippingPrice = itemsPrice === 0 || itemsPrice >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  const taxPrice = lines.reduce((sum, line) => sum + line.tax, 0);
  const tipPrice = Math.min(Math.max(0, Math.round(tip)), MAX_TIP);
  const giftPrice = gift ? GIFT_FEE : 0;
  const pointsUsed = pointsFor(itemsPrice, discount, points);
  return { itemsPrice, discount, shippingPrice, taxPrice, tipPrice, giftPrice, pointsUsed, totalPrice: itemsPrice - discount + shippingPrice + taxPrice + tipPrice + giftPrice - pointsUsed };
};

/** Straight-line distance, lengthened by 30% because roads are not straight. */
const roadDistanceKm = (a, b) => {
  const rad = (deg) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10;
};

const rideFare = (product, km) => Math.round(product.price + (product.perKm || PER_KM) * km);

const RENT_KM = 10; // Included in each hour.
const rentFare = (product, hours) => rideFare(product, hours * RENT_KM);

const DAY = 86_400_000;
const nightsBetween = (checkIn, checkOut) => Math.round((checkOut - checkIn) / DAY);
const nightList = (checkIn, nights) =>
  Array.from({ length: nights }, (_, i) => new Date(checkIn.getTime() + i * DAY).toISOString().slice(0, 10));

const stayTax = (product, nights) => Math.round(product.price * nights * taxRate(product));

/** How many are left of this product, or of this exact choice when a seller counts them apart. */
const stockOf = ({ stock, variants }, choice) => (variants ? variants.find((v) => v.choice === choice)?.stock || 0 : stock);

/** What the town pays a partner for one delivery, before the customer's tip, and for meeting guests with the keys. */
const DELIVERY_PAY = 40;
const WELCOME_PAY = 100;

module.exports = { DELIVERY_PAY, WELCOME_PAY, CAPTAIN_SHARE, stockOf, deals, isDeal, priced, choiceExtra, minutesIn, pointsEarned, orderTotals, roadDistanceKm, rideFare, rentFare, RENT_KM, nightsBetween, nightList, stayTax, taxRate, withTax, MAX_TIP };
