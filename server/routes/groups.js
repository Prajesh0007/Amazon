const express = require('express');
const crypto = require('crypto');
const GroupOrder = require('../models/GroupOrder');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');
const { priced } = require('../services/pricing');
const { validate, z } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { items } = require('./orders');

const router = express.Router();
router.use(protect);

const code = z.object({ code: z.string().regex(/^[0-9a-f]{12}$/, 'That link is not complete.') });
const PEOPLE = 10;

const show = async (filter, me) => {
  const group = await GroupOrder.findOne(filter).populate('host', 'name').populate('items.user', 'name').populate('items.product').lean();
  if (!group) throw new AppError(404, 'This group order has ended, or the link is wrong.');
  return {
    code: group.code,
    open: group.open,
    host: group.host?.name.split(' ')[0],
    isHost: String(group.host?._id) === String(me),
    items: group.items.filter((line) => line.product?.isActive && line.user).map((line) => ({ product: priced(line.product), qty: line.qty, choice: line.choice, by: line.user.name.split(' ')[0], mine: String(line.user._id) === String(me) })),
  };
};

router.post('/', writeLimiter, async (req, res) => {
  const group = await GroupOrder.create({ code: crypto.randomBytes(6).toString('hex'), host: req.user._id });
  res.status(201).json({ code: group.code });
});

router.get('/:code', validate({ params: code }), async (req, res) => res.json(await show(req.valid.params, req.user._id)));

/** Replaces what this person wants. Nobody can touch anyone else's dishes. */
router.put('/:code/items', writeLimiter, validate({ params: code, body: z.object({ items: z.union([items, z.array(z.never()).max(0)]) }) }), async (req, res) => {
  const wanted = req.valid.body.items;
  const ids = [...new Set(wanted.map((line) => line.product))];
  if ((await Product.countDocuments({ _id: { $in: ids }, serviceType: 'Food', isActive: true })) !== ids.length) throw new AppError(400, 'A group order is for dishes that are still on the menu.');
  const user = req.user._id;
  const group = await GroupOrder.findOne(req.valid.params).lean();
  if (!group?.open) throw new AppError(409, 'This group order is closed.');
  const people = new Set(group.items.map((line) => String(line.user)));
  if (!people.has(String(user)) && people.size >= PEOPLE) throw new AppError(409, `A group order is for up to ${PEOPLE} people.`);
  // One step, so two friends choosing at the same moment both keep their dishes.
  const mine = wanted.map((line) => ({ ...line, product: new Product.base.Types.ObjectId(line.product), user }));
  const saved = await GroupOrder.updateOne({ ...req.valid.params, open: true }, [{ $set: { items: { $concatArrays: [{ $filter: { input: '$items', cond: { $ne: ['$$this.user', user] } } }, { $literal: mine }] } } }], { updatePipeline: true });
  if (!saved.matchedCount) throw new AppError(409, 'This group order is closed.');
  res.json(await show(req.valid.params, user));
});

/** The host stops new dishes and takes everything to their own cart. */
router.post('/:code/close', validate({ params: code }), async (req, res) => {
  const closed = await GroupOrder.updateOne({ ...req.valid.params, host: req.user._id }, { $set: { open: false } });
  if (!closed.matchedCount) throw new AppError(403, 'Only the person who started this order can close it.');
  res.json(await show(req.valid.params, req.user._id));
});

module.exports = router;
