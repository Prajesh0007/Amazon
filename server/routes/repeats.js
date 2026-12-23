const express = require('express');
const Order = require('../models/Order');
const RepeatOrder = require('../models/RepeatOrder');
const AppError = require('../utils/AppError');
const { validate, z, objectId, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { dayFrom } = require('../services/repeats');

const router = express.Router();
router.use(protect);

const mine = (user) => RepeatOrder.find({ user }).sort({ nextOn: 1 }).populate('items.product', 'name').lean();

router.get('/', async (req, res) => res.json(await mine(req.user._id)));

/** Repeats the groceries of an earlier order, starting a week from today. */
router.post('/', writeLimiter, validate({ body: z.object({ order: objectId }) }), async (req, res) => {
  const order = await Order.findOne({ _id: req.valid.body.order, user: req.user._id }).lean();
  const items = (order?.orderItems || []).filter((line) => line.serviceType === 'Grocery').map(({ product, qty, choice }) => ({ product, qty, choice }));
  if (!items.length) throw new AppError(409, 'Only groceries can be repeated every week.');
  if ((await RepeatOrder.countDocuments({ user: req.user._id })) >= 5) throw new AppError(409, 'You can keep up to 5 weekly orders. Stop one first.');
  await RepeatOrder.create({ user: req.user._id, items, shippingAddress: order.shippingAddress, nextOn: dayFrom(7) });
  res.status(201).json(await mine(req.user._id));
});

router.delete('/:id', validate({ params: idParam }), async (req, res) => {
  await RepeatOrder.deleteOne({ _id: req.valid.params.id, user: req.user._id });
  res.json(await mine(req.user._id));
});

module.exports = router;
