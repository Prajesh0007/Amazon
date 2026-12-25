const express = require('express');
const RoleApplication = require('../models/RoleApplication');
const AppError = require('../utils/AppError');
const { validate, z, text } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');

const SKILLS = ['Ride', 'Cleaning', 'Plumbing', 'Electrical', 'AC Repair', 'Salon', 'Repair', 'Food delivery', 'Grocery delivery', 'Medicine delivery', 'Shopping delivery', 'Stay welcome'];

const router = express.Router();
router.use(protect);

router.get('/mine', async (req, res) => {
  res.json(await RoleApplication.findOne({ user: req.user._id }).sort({ createdAt: -1 }).select('-decidedBy').lean());
});

router.post(
  '/',
  writeLimiter,
  validate({ body: z.object({ role: z.enum(['seller', 'captain']), businessName: text(2, 80, 'The name'), note: z.string().trim().max(500).optional(), skills: z.array(z.enum(SKILLS)).min(1).max(SKILLS.length).optional() }).refine((v) => v.role !== 'captain' || v.skills, { path: ['skills'], message: 'Choose what you can do.' }) }),
  async (req, res) => {
    if (req.user.role !== 'user') throw new AppError(409, `Your account is already set up as ${req.user.role === 'admin' ? 'an admin' : `a ${req.user.role}`}.`);
    if (await RoleApplication.exists({ user: req.user._id, status: 'pending' })) throw new AppError(409, 'You already have an application waiting for review.');
    const application = await RoleApplication.create({ ...req.valid.body, user: req.user._id });
    res.status(201).json(application);
  },
);

module.exports = router;
module.exports.SKILLS = SKILLS;
