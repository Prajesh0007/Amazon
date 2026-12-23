const express = require('express');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { validate, z, objectId } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

const readCart = async (userId) => {
  const cart = await Cart.findOne({ user: userId }).populate('items.product').lean();
  return { items: (cart?.items || []).filter((item) => item.product?.isActive) };
};

router.get('/', async (req, res) => res.json(await readCart(req.user._id)));

router.post(
  '/',
  validate({ body: z.object({ items: z.array(z.object({ product: objectId, qty: z.coerce.number().int().min(1).max(20), choice: z.string().trim().max(60).default('') })).max(50, 'A cart can hold up to 50 different items.') }) }),
  async (req, res) => {
    const unique = [...new Map(req.valid.body.items.map((item) => [`${item.product}|${item.choice}`, item])).values()];
    const known = new Set((await Product.find({ _id: { $in: unique.map((item) => item.product) }, isActive: true }).distinct('_id')).map(String));
    await Cart.updateOne({ user: req.user._id }, { $set: { items: unique.filter((item) => known.has(item.product)) } }, { upsert: true });
    res.json(await readCart(req.user._id));
  },
);

module.exports = router;
