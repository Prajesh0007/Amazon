const express = require('express');
const Paper = require('../models/Paper');
const RoleApplication = require('../models/RoleApplication');
const AppError = require('../utils/AppError');
const { validate, z, text } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');
const { papersBody, checkPapers, panPrint } = require('../services/papers');
const { readPicture, pictureType, checkSpace } = require('../utils/picture');

const SKILLS = ['Ride', 'Cleaning', 'Plumbing', 'Electrical', 'AC Repair', 'Salon', 'Repair', 'Food delivery', 'Grocery delivery', 'Medicine delivery', 'Shopping delivery', 'Stay welcome'];

const router = express.Router();
router.use(protect);

router.get('/mine', async (req, res) => {
  res.json(await RoleApplication.findOne({ user: req.user._id }).sort({ createdAt: -1 }).select('-decidedBy').lean());
});

/** Which photos are already here. The photos themselves never come back out. */
router.get('/papers', async (req, res) => res.json(await Paper.find({ user: req.user._id }).distinct('kind')));

router.put('/papers/:kind', writeLimiter, validate({ params: z.object({ kind: z.enum(Paper.KINDS) }) }), readPicture, async (req, res) => {
  if (await RoleApplication.exists({ user: req.user._id, status: 'pending' })) throw new AppError(409, 'Your application is already being checked.');
  const type = pictureType(req.body, 'Choose a JPEG, PNG or WebP photo.');
  await checkSpace(Paper, 40);
  await Paper.updateOne({ user: req.user._id, kind: req.valid.params.kind }, { $set: { image: req.body, bytes: req.body.length, type, createdAt: new Date() } }, { upsert: true });
  res.status(204).end();
});

router.post(
  '/',
  writeLimiter,
  validate({ body: z.object({ role: z.enum(['seller', 'captain']), businessName: text(2, 80, 'The name'), note: z.string().trim().max(500).optional(), skills: z.array(z.enum(SKILLS)).min(1).max(SKILLS.length).optional(), papers: papersBody.optional() }).refine((v) => v.role !== 'captain' || v.skills, { path: ['skills'], message: 'Choose what you can do.' }) }),
  async (req, res) => {
    if (req.user.role !== 'user') throw new AppError(409, `Your account is already set up as ${req.user.role === 'admin' ? 'an admin' : `a ${req.user.role}`}.`);
    if (await RoleApplication.exists({ user: req.user._id, status: 'pending' })) throw new AppError(409, 'You already have an application waiting for review.');
    const { papers, ...body } = req.valid.body;
    if (body.role === 'captain') checkPapers(body.skills || [], papers, await Paper.find({ user: req.user._id }).distinct('kind'));
    const application = await RoleApplication.create({ ...body, ...(body.role === 'captain' && { papers, panPrint: panPrint(papers.pan) }), user: req.user._id }).catch((error) => {
      throw error.code === 11000 && error.message.includes('panPrint') ? new AppError(409, 'A partner with this PAN is already registered. Write to the help desk if that is not you.') : error;
    });
    res.status(201).json(application);
  },
);

module.exports = router;
module.exports.SKILLS = SKILLS;
