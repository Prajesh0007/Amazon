const express = require('express');
const Order = require('../models/Order');
const Ticket = require('../models/Ticket');
const AppError = require('../utils/AppError');
const { notify } = require('../services/notices');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');

const router = express.Router();
router.use(protect);

const message = text(2, 1000, 'Your message');

router.get('/', async (req, res) => res.json(await Ticket.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(30).lean()));

router.get('/all', admin, async (req, res) => res.json(await Ticket.find({ open: true }).sort({ updatedAt: 1 }).limit(50).populate('user', 'name email').lean()));

router.post('/', writeLimiter, validate({ body: z.object({ subject: text(3, 80, 'The subject'), text: message, order: objectId.optional() }) }), async (req, res) => {
  const { subject, order } = req.valid.body;
  if (order && !(await Order.exists({ _id: order, user: req.user._id }))) throw new AppError(404, 'We could not find that order.');
  if ((await Ticket.countDocuments({ user: req.user._id, open: true })) >= 5) throw new AppError(409, 'You already have five open questions. Add to one of those.');
  res.status(201).json(await Ticket.create({ user: req.user._id, order, subject, messages: [{ from: 'customer', text: req.valid.body.text }] }));
});

/** Both sides write here. Writing to a closed conversation opens it again. */
router.post('/:id/messages', writeLimiter, validate({ params: idParam, body: z.object({ text: message }) }), async (req, res) => {
  const ticket = await Ticket.findById(req.valid.params.id);
  const mine = ticket && String(ticket.user) === String(req.user._id);
  if (!ticket || !(mine || req.user.role === 'admin')) throw new AppError(404, 'We could not find that conversation.');
  if (ticket.messages.length >= 100) throw new AppError(409, 'This conversation is full. Please start a new one.');
  ticket.messages.push({ from: mine ? 'customer' : 'team', text: req.valid.body.text });
  ticket.open = true;
  await ticket.save();
  if (!mine) await notify(ticket.user, `The help desk answered: ${ticket.subject}`, '/help');
  res.json(ticket);
});

router.post('/:id/close', validate({ params: idParam }), async (req, res) => {
  const owner = req.user.role === 'admin' ? {} : { user: req.user._id };
  const closed = await Ticket.updateOne({ _id: req.valid.params.id, ...owner }, { $set: { open: false } });
  if (!closed.matchedCount) throw new AppError(404, 'We could not find that conversation.');
  res.status(204).end();
});

module.exports = router;
