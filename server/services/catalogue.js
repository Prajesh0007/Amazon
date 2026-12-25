const Product = require('../models/Product');
const Business = require('../models/Business');
const User = require('../models/User');
const StayNight = require('../models/StayNight');
const { nightsBetween, nightList, isDeal, priced } = require('./pricing');
const { isConnected } = require('../config/db');
const { PRODUCTS, BUSINESSES } = require('../data/catalog');

/**
 * One place that reads products. It uses MongoDB when connected and the built-in sample
 * catalogue otherwise, and says which with `demo`, so the site can tell visitors.
 */
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (keyword) => (keyword || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);

const QUICK_MINUTES = 15;
const LIGHT_KCAL = 500;
const FILLING_GRAMS = 20;

const SORTS = {
  newest: { createdAt: -1, _id: 1 },
  'price-low': { price: 1, _id: 1 },
  'price-high': { price: -1, _id: 1 },
  rating: { rating: -1, numReviews: -1, _id: 1 },
};

const toMongo = (q) => {
  const filter = { isActive: true };
  // Dishes are found inside restaurants, so a list of everything leaves them out.
  filter.serviceType = q.serviceType || { $ne: 'Food' };
  if (q.category) filter.category = q.category;
  if (q.brand) filter.brand = q.brand;
  if (q.veg) filter.isVeg = true;
  if (q.ac) filter.hasAC = true;
  if (q.bestSeller) filter.isBestSeller = true;
  if (q.quick) filter.cookingTime = { $lte: QUICK_MINUTES };
  if (q.light) filter.kcal = { $lte: LIGHT_KCAL };
  if (q.filling) filter.protein = { $gte: FILLING_GRAMS };
  if (q.guests) filter.maxGuests = { $gte: q.guests };
  if (q.minRating) filter.rating = { $gte: q.minRating };
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filter.price = {};
    if (q.minPrice !== undefined) filter.price.$gte = q.minPrice;
    if (q.maxPrice !== undefined) filter.price.$lte = q.maxPrice;
  }
  const terms = words(q.keyword);
  if (terms.length) {
    filter.$and = terms.map((term) => {
      const match = { $regex: escapeRegex(term), $options: 'i' };
      return { $or: [{ name: match }, { category: match }, { brand: match }, { place: match }] };
    });
  }
  return filter;
};

const matches = (q) => {
  const terms = words(q.keyword);
  return (p) =>
    (q.serviceType ? p.serviceType === q.serviceType : p.serviceType !== 'Food') &&
    (!q.category || p.category === q.category) &&
    (!q.brand || p.brand === q.brand) &&
    (!q.veg || p.isVeg === true) &&
    (!q.ac || p.hasAC === true) &&
    (!q.bestSeller || p.isBestSeller) &&
    (!q.quick || p.cookingTime <= QUICK_MINUTES) &&
    (!q.light || p.kcal <= LIGHT_KCAL) &&
    (!q.filling || p.protein >= FILLING_GRAMS) &&
    (!q.guests || p.maxGuests >= q.guests) &&
    (!q.minRating || p.rating >= q.minRating) &&
    (q.minPrice === undefined || p.price >= q.minPrice) &&
    (q.maxPrice === undefined || p.price <= q.maxPrice) &&
    terms.every((term) => [p.name, p.category, p.brand, p.place].some((field) => field?.toLowerCase().includes(term)));
};

const demoSort = {
  'price-low': (a, b) => a.price - b.price,
  'price-high': (a, b) => b.price - a.price,
};

/** Stays with no room left on at least one of these nights. */
async function fullStays(from, to) {
  const start = new Date(`${from}T00:00:00Z`);
  const nights = nightList(start, Math.min(30, Math.max(0, nightsBetween(start, new Date(`${to}T00:00:00Z`)))));
  const taken = await StayNight.find({ night: { $in: nights } }).populate('product', 'stock').lean();
  const kept = await Product.find({ serviceType: 'Stay', blocked: { $in: nights } }).distinct('_id');
  return [...kept, ...taken.filter((row) => row.product && row.booked >= row.product.stock).map((row) => row.product._id)];
}

async function listProducts(q) {
  const page = q.page || 1;
  const limit = q.limit || 24;
  let products;
  let total;
  if (isConnected()) {
    const filter = toMongo(q);
    if (q.serviceType === 'Stay' && q.from && q.to) filter._id = { $nin: await fullStays(q.from, q.to) };
    if (q.deal) filter._id = { $in: (await Product.find(filter).select('serviceType seller').lean()).filter(isDeal).map((p) => p._id) };
    [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).sort(SORTS[q.sort] || SORTS.newest).skip((page - 1) * limit).limit(limit).lean(),
    ]);
  } else {
    const found = PRODUCTS.filter(matches(q)).filter((p) => !q.deal || isDeal(p));
    if (demoSort[q.sort]) found.sort(demoSort[q.sort]);
    total = found.length;
    products = found.slice((page - 1) * limit, page * limit);
  }
  return { products: products.map(priced), page, pages: Math.max(1, Math.ceil(total / limit)), total, demo: !isConnected() };
}

/** One item, with the name of whoever sells it: a person, or one of the town's own shops. */
async function findProduct(id) {
  if (!isConnected()) {
    const found = PRODUCTS.find((p) => p._id === id);
    return found ? { ...priced(found), seller: { name: BUSINESSES.find((b) => b._id === found.business)?.name } } : null;
  }
  const found = await Product.findOne({ _id: id, isActive: true }).lean();
  if (!found) return null;
  const shop = found.business && (await Business.findOne({ _id: found.business, ...SHOWN }).select('name businessType').lean());
  const kitchen = shop?.businessType === 'Restaurant';
  // A seller goes by their own name, except behind the counter of a restaurant.
  const from = found.seller && !kitchen ? await User.findById(found.seller).select('name').lean() : shop;
  return { ...priced(found), seller: { id: found.seller, name: from?.name, ...(kitchen && { restaurant: shop._id }) } };
}

/** The categories, brands and top price that really exist, so filters never lead to an empty page. */
async function facets(serviceType) {
  const base = { isActive: true, serviceType: serviceType || { $ne: 'Food' } };
  const rows = isConnected()
    ? await Product.find(base, 'category brand price').lean()
    : PRODUCTS.filter(matches({ serviceType }));
  const tally = (key) => {
    const counts = new Map();
    rows.forEach((row) => row[key] && counts.set(row[key], (counts.get(row[key]) || 0) + 1));
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  return { categories: tally('category'), brands: tally('brand'), maxPrice: rows.reduce((max, row) => Math.max(max, row.price), 0) };
}

/** What visitors may see: not one that is waiting for an admin, or whose owner is suspended. */
const SHOWN = { review: null, paused: { $ne: true } };
const listBusinesses = (businessType) =>
  isConnected()
    ? Business.find({ ...SHOWN, ...(businessType && { businessType }) }).select('-reviewNote').sort({ rating: -1 }).limit(50).lean().then((rows) => rows.map(({ owner, ...row }) => ({ ...row, owned: Boolean(owner) })))
    : BUSINESSES.filter((b) => !businessType || b.businessType === businessType);

const DISH_FIELDS = 'name category description price choices images isVeg cookingTime kcal protein rating numReviews isBestSeller business serviceType stock';
/**
 * Restaurants whose name, cooking or menu fits the search, each with the dishes that matched.
 * shortcut: reads every open menu for each search. Fine for a town, but use a text index past a few hundred restaurants.
 */
async function findRestaurants({ keyword, sort, ...filters }) {
  const places = await listBusinesses('Restaurant');
  const menus = isConnected()
    ? await Product.find({ business: { $in: places.map((place) => place._id) }, serviceType: 'Food', isActive: true }).select(DISH_FIELDS).lean()
    : PRODUCTS.filter((p) => p.serviceType === 'Food');
  const terms = words(keyword).map((term) => (term.length > 3 ? term.replace(/s$/, '') : term));
  const has = (texts) => terms.every((term) => texts.some((value) => value?.toLowerCase().includes(term)));
  const picky = Object.values(filters).some((value) => value !== undefined && value !== false);
  const fits = matches({ ...filters, serviceType: 'Food' });
  const found = places.map((place) => {
    const byName = terms.length > 0 && has([place.name, ...(place.tags || [])]);
    const menu = menus.filter((dish) => String(dish.business) === String(place._id) && fits(dish));
    const named = menu.filter((dish) => has([dish.name, dish.category, dish.description]));
    const dishes = named.length || !byName ? named : menu;
    const best = dishes.sort((a, b) => b.isBestSeller - a.isBestSeller || b.rating - a.rating).slice(0, 3).map(priced);
    return { ...place, matching: dishes.length, dishes: best, fits: byName ? !picky || dishes.length > 0 : dishes.length > 0 || (!terms.length && !picky) };
  }).filter((place) => place.fits).map(({ fits: _, ...place }) => place);
  const minutes = (place) => parseInt(place.avgDeliveryTime, 10) || 60;
  const orders = { rating: (a, b) => b.rating - a.rating, fast: (a, b) => minutes(a) - minutes(b), cheap: (a, b) => (a.avgCostForTwo || 0) - (b.avgCostForTwo || 0) };
  return orders[sort] ? found.sort(orders[sort]) : found;
}

/** One restaurant and everything on its menu. */
async function findRestaurant(id) {
  if (!isConnected()) {
    const found = BUSINESSES.find((b) => b._id === id && b.businessType === 'Restaurant');
    return found ? { ...found, dishes: PRODUCTS.filter((p) => p.business === id).map(priced) } : null;
  }
  const found = await Business.findOne({ _id: id, businessType: 'Restaurant', ...SHOWN }).select('-owner -reviewNote').lean();
  return found && { ...found, dishes: (await Product.find({ business: id, serviceType: 'Food', isActive: true }).sort({ category: 1, price: 1 }).limit(200).lean()).map(priced) };
}

/** Up to three things of the same kind that are in stock, closest in price first. */
async function swapsFor(id) {
  const wanted = await findProduct(id);
  if (!wanted) return [];
  const { products } = await listProducts({ serviceType: wanted.serviceType, category: wanted.category, limit: 48 });
  return products.filter((p) => String(p._id) !== String(wanted._id) && p.stock > 0).sort((a, b) => Math.abs(a.price - wanted.price) - Math.abs(b.price - wanted.price)).slice(0, 3);
}

/** The same medicine for less, a tablet at a time. Only pairs a pharmacist has checked, and never a sold-out one. */
async function cheaperThan(id) {
  if (!isConnected()) return [];
  const wanted = await Product.findOne({ _id: id, isActive: true, saltChecked: true, salt: { $exists: true } }).lean();
  if (!wanted) return [];
  const each = ({ price, units }) => price / units;
  const others = (await Product.find({ _id: { $ne: wanted._id }, salt: wanted.salt, saltChecked: true, isActive: true, stock: { $gt: 0 } }).limit(20).lean()).map(priced);
  return others.filter((other) => each(other) < each(priced(wanted))).sort((a, b) => each(a) - each(b)).slice(0, 3).map((other) => ({ ...other, saves: Math.round((1 - each(other) / each(priced(wanted))) * 100) }));
}

module.exports = { findRestaurants, findRestaurant, cheaperThan, swapsFor, listProducts, findProduct, facets, listBusinesses };
