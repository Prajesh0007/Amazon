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

const SORTS = {
  newest: { createdAt: -1, _id: 1 },
  'price-low': { price: 1, _id: 1 },
  'price-high': { price: -1, _id: 1 },
  rating: { rating: -1, numReviews: -1, _id: 1 },
};

const toMongo = (q) => {
  const filter = { isActive: true };
  if (q.serviceType) filter.serviceType = q.serviceType;
  if (q.category) filter.category = q.category;
  if (q.brand) filter.brand = q.brand;
  if (q.veg) filter.isVeg = true;
  if (q.ac) filter.hasAC = true;
  if (q.bestSeller) filter.isBestSeller = true;
  if (q.quick) filter.cookingTime = { $lte: QUICK_MINUTES };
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
    (!q.serviceType || p.serviceType === q.serviceType) &&
    (!q.category || p.category === q.category) &&
    (!q.brand || p.brand === q.brand) &&
    (!q.veg || p.isVeg === true) &&
    (!q.ac || p.hasAC === true) &&
    (!q.bestSeller || p.isBestSeller) &&
    (!q.quick || p.cookingTime <= QUICK_MINUTES) &&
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
  const from = found.seller ? await User.findById(found.seller).select('name').lean() : await Business.findById(found.business).select('name').lean();
  return { ...priced(found), seller: { id: found.seller, name: from?.name } };
}

/** The categories, brands and top price that really exist, so filters never lead to an empty page. */
async function facets(serviceType) {
  const base = { isActive: true, ...(serviceType && { serviceType }) };
  const rows = isConnected()
    ? await Product.find(base, 'category brand price').lean()
    : PRODUCTS.filter((p) => !serviceType || p.serviceType === serviceType);
  const tally = (key) => {
    const counts = new Map();
    rows.forEach((row) => row[key] && counts.set(row[key], (counts.get(row[key]) || 0) + 1));
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  return { categories: tally('category'), brands: tally('brand'), maxPrice: rows.reduce((max, row) => Math.max(max, row.price), 0) };
}

const listBusinesses = (businessType) =>
  isConnected()
    ? Business.find(businessType ? { businessType } : {}).select('-owner').sort({ rating: -1 }).limit(50).lean()
    : BUSINESSES.filter((b) => !businessType || b.businessType === businessType);

/** Up to three things of the same kind that are in stock, closest in price first. */
async function swapsFor(id) {
  const wanted = await findProduct(id);
  if (!wanted) return [];
  const { products } = await listProducts({ serviceType: wanted.serviceType, category: wanted.category, limit: 48 });
  return products.filter((p) => String(p._id) !== String(wanted._id) && p.stock > 0).sort((a, b) => Math.abs(a.price - wanted.price) - Math.abs(b.price - wanted.price)).slice(0, 3);
}

module.exports = { swapsFor, listProducts, findProduct, facets, listBusinesses };
