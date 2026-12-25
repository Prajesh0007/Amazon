const express = require('express');
const Product = require('../models/Product');
const Review = require('../models/Review');
const Question = require('../models/Question');
const Order = require('../models/Order');
const StockAlert = require('../models/StockAlert');
const Photo = require('../models/Photo');
const AppError = require('../utils/AppError');
const catalogue = require('../services/catalogue');
const { isConnected } = require('../config/db');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { requireDb, writeLimiter } = require('../middleware/security');
const { notify, tellWaiting } = require('../services/notices');
const { hasHad, updateRating } = require('../services/reviews');

const router = express.Router();

// Empty and "All" both mean "do not filter by this".
const optional = (schema) => z.preprocess((value) => (value === '' || value === 'All' ? undefined : value), schema.optional());
const flag = optional(z.enum(['0', '1', 'true', 'false']).transform((value) => value === '1' || value === 'true'));
const money = optional(z.coerce.number().min(0).max(10_000_000));
const serviceType = optional(z.enum(Product.SERVICE_TYPES));

const listQuery = z.object({
  serviceType,
  keyword: optional(z.string().trim().max(80)),
  category: optional(z.string().trim().max(60)),
  brand: optional(z.string().trim().max(60)),
  minPrice: money,
  maxPrice: money,
  minRating: optional(z.coerce.number().min(0).max(5)),
  guests: optional(z.coerce.number().int().min(1).max(30)),
  veg: flag,
  ac: flag,
  bestSeller: flag,
  quick: flag,
  light: flag,
  filling: flag,
  deal: flag,
  from: optional(z.iso.date()),
  to: optional(z.iso.date()),
  sort: optional(z.enum(['newest', 'price-low', 'price-high', 'rating'])),
  page: optional(z.coerce.number().int().min(1).max(1000)),
  limit: optional(z.coerce.number().int().min(1).max(48)),
});

// A picture uploaded here, or one from another website.
const imageUrl = z.union([z.string().regex(/^\/api\/photos\/[0-9a-f]{24}$/), z.url({ protocol: /^https$/ }).max(500)], { error: 'Add a picture, or an address that starts with https://' });

const ALLERGENS = ['Milk', 'Gluten', 'Nuts', 'Eggs', 'Fish', 'Shellfish', 'Soy', 'Sesame', 'Mustard'];

const productBody = z.object({
  name: text(3, 160, 'The name'),
  description: text(10, 4000, 'The description'),
  price: z.coerce.number({ error: 'Enter a price.' }).min(1, 'The price must be at least ₹1.').max(10_000_000),
  category: text(2, 60, 'The category'),
  brand: z.string().trim().max(60).optional(),
  images: z.array(imageUrl).min(1, 'Add at least one image address.').max(6),
  stock: z.coerce.number({ error: 'Enter how many you have.' }).int('Stock must be a whole number.').min(0).max(100_000),
  serviceType: z.enum(['Shopping', 'Food', 'Grocery', 'Pharmacy', 'Stay']).optional(), // The model fills in Shopping for a new item.
  // For a stay, stock is the number of rooms.
  place: z.string().trim().min(2, 'Say where it is.').max(60).optional(),
  maxGuests: z.coerce.number().int().min(1).max(30).optional(),
  hasAC: z.boolean().optional(),
  amenities: z.array(z.string().trim().min(2).max(30)).max(12).optional(),
  isVeg: z.boolean().optional(),
  allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).optional(),
  kcal: z.coerce.number().int().min(0).max(5000).optional(),
  protein: z.coerce.number().int().min(0).max(300).optional(),
  at: z.object({ lat: z.number().min(6).max(38), lng: z.number().min(68).max(98) }).optional(),
  rules: z.string().trim().max(600).optional(),
  checkInHour: z.coerce.number().int().min(0).max(23).optional(),
  directions: z.string().trim().max(600).optional(),
  timeToDeliver: z.string().trim().max(40).optional(),
  // Values are joined with commas in an order, so they cannot contain one.
  choices: z.array(z.object({ name: text(2, 20, 'The choice'), values: z.array(z.string().trim().min(1).max(20).regex(/^[^,]+$/, 'A value cannot contain a comma.')).min(1).max(12), add: z.array(z.number().min(0).max(100_000)).max(12).optional() })).max(3, 'Offer up to three choices, like size and colour.').optional(),
});

router.get('/', validate({ query: listQuery }), async (req, res) => res.json(await catalogue.listProducts(req.valid.query)));

router.get('/facets', validate({ query: z.object({ serviceType }) }), async (req, res) => res.json(await catalogue.facets(req.valid.query.serviceType)));

router.get('/businesses', validate({ query: z.object({ businessType: optional(z.string().max(30)) }) }), async (req, res) =>
  res.json(await catalogue.listBusinesses(req.valid.query.businessType)),
);

/** Restaurants only. A dish that people search for brings up the places that cook it. */
router.get(
  '/restaurants',
  validate({ query: listQuery.pick({ keyword: true, category: true, maxPrice: true, veg: true, quick: true, light: true, filling: true }).extend({ sort: optional(z.enum(['rating', 'fast', 'cheap'])) }) }),
  async (req, res) => res.json(await catalogue.findRestaurants(req.valid.query)),
);

router.get('/restaurants/:id', validate({ params: idParam }), async (req, res) => {
  const found = await catalogue.findRestaurant(req.valid.params.id);
  if (!found) throw new AppError(404, 'This restaurant is not open here any more.');
  res.json(found);
});

/** Two products side by side, using only facts from the catalogue. */
router.get('/compare', validate({ query: z.object({ a: objectId, b: objectId }) }), async (req, res) => {
  const [a, b] = await Promise.all([catalogue.findProduct(req.valid.query.a), catalogue.findProduct(req.valid.query.b)]);
  if (!a || !b) throw new AppError(404, 'One of those products is no longer available.');
  const rupees = (value) => `₹${value.toLocaleString('en-IN')}`;
  const rows = [
    { feature: 'Price', a: rupees(a.price), b: rupees(b.price), better: a.price === b.price ? null : a.price < b.price ? 'a' : 'b' },
    {
      feature: 'Rating',
      a: a.numReviews ? `${a.rating} from ${a.numReviews}` : 'No reviews yet',
      b: b.numReviews ? `${b.rating} from ${b.numReviews}` : 'No reviews yet',
      better: !a.numReviews || !b.numReviews || a.rating === b.rating ? null : a.rating > b.rating ? 'a' : 'b',
    },
    { feature: 'Delivery', a: a.timeToDeliver, b: b.timeToDeliver, better: null },
  ];
  const specsA = a.specifications || {};
  const specsB = b.specifications || {};
  for (const key of new Set([...Object.keys(specsA), ...Object.keys(specsB)])) {
    rows.push({ feature: key, a: specsA[key] || 'Not listed', b: specsB[key] || 'Not listed', better: null });
  }
  res.json({ a, b, rows });
});

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const product = await catalogue.findProduct(req.valid.params.id);
  if (!product) throw new AppError(404, 'This product is no longer available.');
  res.json(product);
});

router.post('/', requireDb, protect, admin, validate({ body: productBody }), async (req, res) => {
  const product = await Product.create({ ...req.valid.body, seller: req.user._id });
  res.status(201).json(product);
});

router.put('/:id', requireDb, protect, admin, validate({ params: idParam, body: productBody.partial() }), async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.valid.params.id, { $set: req.valid.body }, { returnDocument: 'after', runValidators: true });
  if (!product) throw new AppError(404, 'This product does not exist.');
  await tellWaiting(product._id);
  res.json(product);
});

router.get('/:id/cheaper', validate({ params: idParam }), async (req, res) => res.json(await catalogue.cheaperThan(req.valid.params.id)));

/** What people ordered along with this, most often first. */
router.get('/:id/together', validate({ params: idParam }), async (req, res) => {
  if (!isConnected()) return res.json([]);
  const id = req.valid.params.id.toLowerCase();
  const orders = await Order.find({ 'orderItems.product': id, status: { $ne: 'Cancelled' } }).sort({ createdAt: -1 }).limit(200).select('orderItems.product').lean();
  const counts = {};
  orders.forEach((order) => new Set(order.orderItems.map((line) => String(line.product))).forEach((other) => { counts[other] = (counts[other] || 0) + 1; }));
  delete counts[id];
  const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
  const found = await Promise.all(best.map(catalogue.findProduct));
  return res.json(found.filter((product) => product?.stock > 0));
});

/** What to buy instead of something that is sold out. */
router.get('/:id/swaps', validate({ params: idParam }), async (req, res) => res.json(await catalogue.swapsFor(req.valid.params.id)));

/** "Tell me when it is back." */
router.post('/:id/waiting', requireDb, protect, writeLimiter, validate({ params: idParam }), async (req, res) => {
  const alert = { product: req.valid.params.id, user: req.user._id };
  if (!(await Product.exists({ _id: alert.product, isActive: true, stock: 0 }))) throw new AppError(409, 'This item is in stock now.');
  await StockAlert.updateOne(alert, {}, { upsert: true });
  res.status(204).end();
});

router.get('/:id/reviews', validate({ params: idParam }), async (req, res) => {
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (!isConnected()) return res.json({ reviews: [], breakdown, total: 0 });
  const product = Product.base.Types.ObjectId.createFromHexString(req.valid.params.id);
  const [reviews, counts] = await Promise.all([
    Review.find({ product }).sort({ createdAt: -1 }).limit(30).select('user rating comment photos isVerified createdAt').populate('user', 'name -_id').lean(),
    Review.aggregate([{ $match: { product } }, { $group: { _id: '$rating', count: { $sum: 1 } } }]),
  ]);
  counts.forEach(({ _id, count }) => {
    breakdown[_id] = count;
  });
  return res.json({ reviews: reviews.map(({ user, ...review }) => ({ ...review, name: user?.name || 'Deleted account' })), breakdown, total: Object.values(breakdown).reduce((a, b) => a + b, 0) });
});

router.post(
  '/:id/reviews',
  requireDb,
  protect,
  writeLimiter,
  validate({ params: idParam, body: z.object({ rating: z.coerce.number().int().min(1, 'Choose from 1 to 5 stars.').max(5), comment: text(5, 2000, 'Your review'), photos: z.array(z.string().regex(/^\/api\/photos\/[0-9a-f]{24}$/)).max(3, 'Add up to three photos.').default([]) }) }),
  async (req, res) => {
    const { id } = req.valid.params;
    const product = await Product.findOne({ _id: id, isActive: true });
    if (!product) throw new AppError(404, 'This product is no longer available.');
    if (String(product.seller) === String(req.user._id)) throw new AppError(403, 'You cannot review your own product.');

    if (!(await hasHad(req.user._id, id))) throw new AppError(403, 'You can review this once you have received it, stayed there or had the job done.');
    const { photos } = req.valid.body;
    if (photos.length) {
      if ((await Photo.countDocuments({ _id: { $in: photos.map((url) => url.slice(-24)) }, owner: req.user._id })) !== new Set(photos).size) throw new AppError(400, 'Add your own photos.');
    }
    await Review.updateOne({ product: id, user: req.user._id }, { $set: { ...req.valid.body, isVerified: true } }, { upsert: true });

    await updateRating(product._id);
    res.status(201).json({ message: 'Review saved.' });
  },
);

router.get('/:id/questions', validate({ params: idParam }), async (req, res) => {
  if (!isConnected()) return res.json([]);
  return res.json(await Question.find({ product: req.valid.params.id }).sort({ createdAt: -1 }).limit(50).select('-user').lean());
});

router.post('/:id/questions', requireDb, protect, writeLimiter, validate({ params: idParam, body: z.object({ question: text(5, 500, 'Your question') }) }), async (req, res) => {
  const { id } = req.valid.params;
  if (!(await Product.exists({ _id: id, isActive: true }))) throw new AppError(404, 'This product is no longer available.');
  const { _id, question, createdAt } = await Question.create({ product: id, user: req.user._id, question: req.valid.body.question });
  res.status(201).json({ _id, question, createdAt, isAnswered: false });
});

router.put(
  '/:id/questions/:questionId',
  requireDb,
  protect,
  validate({ params: z.object({ id: objectId, questionId: objectId }), body: z.object({ answer: text(2, 1000, 'Your answer') }) }),
  async (req, res) => {
    const { id, questionId } = req.valid.params;
    const product = await Product.findById(id).lean();
    const owns = product && String(product.seller) === String(req.user._id);
    if (!owns && req.user.role !== 'admin') throw new AppError(403, 'Only the seller can answer questions about this product.');
    const question = await Question.findOneAndUpdate(
      { _id: questionId, product: id },
      { $set: { answer: req.valid.body.answer, answeredBy: req.user.name, isAnswered: true } },
      { returnDocument: 'after' },
    );
    if (!question) throw new AppError(404, 'That question does not exist.');
    await notify(question.user, `Your question about ${product.name} has an answer.`, `/product/${id}`);
    res.json({ ...question.toObject(), user: undefined });
  },
);

module.exports = router;
module.exports.productBody = productBody;
module.exports.imageUrl = imageUrl;
