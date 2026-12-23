const express = require('express');
const Product = require('../models/Product');
const Refill = require('../models/Refill');
const AppError = require('../utils/AppError');
const { priced } = require('../services/pricing');
const { validate, z, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res) => {
  const refills = await Refill.find({ user: req.user._id }).sort({ nextOn: 1 }).populate('product').lean();
  res.json(refills.filter((refill) => refill.product?.isActive).map((refill) => ({ ...refill, product: priced(refill.product) })));
});

/** Zero days turns the reminder off. */
router.put('/:id', validate({ params: idParam, body: z.object({ everyDays: z.union([0, 15, 30, 60, 90].map((days) => z.literal(days))) }) }), async (req, res) => {
  const key = { user: req.user._id, product: req.valid.params.id };
  const { everyDays } = req.valid.body;
  if (!everyDays) {
    await Refill.deleteOne(key);
    return res.json({ everyDays });
  }
  if (!(await Product.exists({ _id: key.product, serviceType: 'Pharmacy', isActive: true }))) throw new AppError(404, 'Reminders are for health items that are still sold.');
  await Refill.updateOne(key, { $set: { everyDays, nextOn: new Date(Date.now() + everyDays * 86_400_000) } }, { upsert: true });
  return res.json({ everyDays });
});

module.exports = router;
