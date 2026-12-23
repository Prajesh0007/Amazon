const express = require('express');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const ShoppingList = require('../models/ShoppingList');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const AppError = require('../utils/AppError');
const { priced } = require('../services/pricing');

const router = express.Router();
router.use(protect);

const readCart = async (userId) => {
  const cart = await Cart.findOne({ user: userId }).populate('items.product').lean();
  return { items: (cart?.items || []).filter((item) => item.product?.isActive).map((item) => ({ ...item, product: priced(item.product) })) };
};

router.get('/', async (req, res) => res.json(await readCart(req.user._id)));

const items = z.array(z.object({ product: objectId, qty: z.coerce.number().int().min(1).max(20), choice: z.string().trim().max(60).default('') })).max(50, 'A cart can hold up to 50 different items.');

router.post(
  '/',
  validate({ body: z.object({ items }) }),
  async (req, res) => {
    const unique = [...new Map(req.valid.body.items.map((item) => [`${item.product}|${item.choice}`, item])).values()];
    const known = new Set((await Product.find({ _id: { $in: unique.map((item) => item.product) }, isActive: true }).distinct('_id')).map(String));
    await Cart.updateOne({ user: req.user._id }, { $set: { items: unique.filter((item) => known.has(item.product)) } }, { upsert: true });
    res.json(await readCart(req.user._id));
  },
);

/** Lists people name themselves, such as "Every Sunday". */
const readLists = async (user) => {
  const lists = await ShoppingList.find({ user: user._id }).sort({ _id: 1 }).populate('items.product').lean();
  return lists.map(({ _id, name, items: rows }) => ({ _id, name, items: rows.filter((row) => row.product?.isActive).map((row) => ({ ...row, product: priced(row.product) })) }));
};

router.get('/lists', async (req, res) => res.json(await readLists(req.user)));

router.post('/lists', validate({ body: z.object({ name: text(2, 40, 'The name'), items: items.min(1, 'Put something in your cart first.') }) }), async (req, res) => {
  if ((await ShoppingList.countDocuments({ user: req.user._id })) >= 10) throw new AppError(409, 'You can keep up to 10 lists. Remove one first.');
  const known = new Set((await Product.find({ _id: { $in: req.valid.body.items.map((item) => item.product) }, isActive: true }).distinct('_id')).map(String));
  await ShoppingList.create({ user: req.user._id, name: req.valid.body.name, items: req.valid.body.items.filter((item) => known.has(item.product)) });
  res.status(201).json(await readLists(req.user));
});

router.delete('/lists/:id', validate({ params: idParam }), async (req, res) => {
  await ShoppingList.deleteOne({ _id: req.valid.params.id, user: req.user._id });
  res.json(await readLists(req.user));
});

module.exports = router;
