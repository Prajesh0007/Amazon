const express = require('express');
const Dose = require('../models/Dose');
const AppError = require('../utils/AppError');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');

const { inFamily } = require('./auth');

const router = express.Router();
router.use(protect);

const TIMES = ['morning', 'noon', 'evening', 'night'];
const dayInIndia = (back = 0) => new Date(Date.now() + 5.5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);

router.get('/', async (req, res) => {
  const doses = await Dose.find({ user: req.user._id }).lean();
  const today = dayInIndia();
  res.json(doses.map(({ _id, who, name, times, taken }) => ({ _id, who, name, times, taken: taken.filter((mark) => mark.startsWith(today)).map((mark) => mark.slice(11)) })));
});

router.post('/', validate({ body: z.object({ who: objectId.nullable().default(null), name: text(2, 60, 'The name'), times: z.array(z.enum(TIMES)).min(1, 'Choose at least one time of day.') }) }), async (req, res) => {
  if ((await Dose.countDocuments({ user: req.user._id })) >= 40) throw new AppError(409, 'The checklists hold up to 40 medicines.');
  const { who, name, times } = req.valid.body;
  const { _id } = await Dose.create({ user: req.user._id, who: inFamily(req.user, who), name, times: TIMES.filter((time) => times.includes(time)) });
  res.status(201).json({ _id });
});

router.put('/:id/taken', validate({ params: idParam, body: z.object({ time: z.enum(TIMES), taken: z.boolean() }) }), async (req, res) => {
  const { time, taken } = req.valid.body;
  const mine = { _id: req.valid.params.id, user: req.user._id };
  const mark = `${dayInIndia()} ${time}`;
  // One step for each tap, so two quick ones are both kept.
  const saved = await Dose.updateOne(mine, taken ? { $addToSet: { taken: mark } } : { $pull: { taken: mark } });
  if (!saved.matchedCount) throw new AppError(404, 'We could not find that medicine.');
  await Dose.updateOne(mine, { $pull: { taken: { $lt: dayInIndia(14) } } });
  res.status(204).end();
});

router.delete('/:id', validate({ params: idParam }), async (req, res) => {
  await Dose.deleteOne({ _id: req.valid.params.id, user: req.user._id });
  res.status(204).end();
});

module.exports = router;
