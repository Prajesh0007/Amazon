/** Every amount the app charges is worked out here, from prices in the database. */
const FREE_DELIVERY_FROM = 1000;
const DELIVERY_FEE = 150;
const TAX_RATE = 0.18;
const MAX_TIP = 500;

const orderTotals = (lines, tip = 0, discount = 0) => {
  const itemsPrice = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const shippingPrice = itemsPrice === 0 || itemsPrice >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  const taxPrice = Math.round((itemsPrice - discount) * TAX_RATE);
  const tipPrice = Math.min(Math.max(0, Math.round(tip)), MAX_TIP);
  return { itemsPrice, discount, shippingPrice, taxPrice, tipPrice, totalPrice: itemsPrice - discount + shippingPrice + taxPrice + tipPrice };
};

/** Straight-line distance, lengthened by 30% because roads are not straight. */
const roadDistanceKm = (a, b) => {
  const rad = (deg) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10;
};

const rideFare = (product, km) => Math.round(product.price + (product.perKm || 12) * km);

const DAY = 86_400_000;
const nightsBetween = (checkIn, checkOut) => Math.round((checkOut - checkIn) / DAY);
const nightList = (checkIn, nights) =>
  Array.from({ length: nights }, (_, i) => new Date(checkIn.getTime() + i * DAY).toISOString().slice(0, 10));

const stayTotal = (product, nights) => Math.round(product.price * nights * (1 + TAX_RATE));

module.exports = { orderTotals, roadDistanceKm, rideFare, nightsBetween, nightList, stayTotal, MAX_TIP, FREE_DELIVERY_FROM, DELIVERY_FEE, TAX_RATE };
