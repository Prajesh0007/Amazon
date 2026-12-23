const express = require('express');
const Prescription = require('../models/Prescription');
const Product = require('../models/Product');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const { notify } = require('../services/notices');
const { validate, z, objectId, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');

const router = express.Router();
router.use(protect);

const APPROVED_DAYS = 90;
/** The first bytes say what a file really is, whatever its name or header claims. */
const kindOf = (file) => {
  if (file.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (file.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (file.subarray(0, 4).toString() === 'RIFF' && file.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
};

router.get('/', async (req, res) => res.json(await Prescription.find({ user: req.user._id }).sort({ createdAt: -1 }).populate('medicines', 'name').lean()));

router.post('/', writeLimiter, express.raw({ type: 'image/*', limit: '1mb' }), async (req, res) => {
  const type = Buffer.isBuffer(req.body) ? kindOf(req.body) : null;
  if (!type) throw new AppError(400, 'Choose a photo of your prescription: a JPEG, PNG or WebP picture.');
  if ((await Prescription.countDocuments({ user: req.user._id, status: 'waiting' })) >= 3) throw new AppError(409, 'Three prescriptions are already waiting. We will look at those first.');
  const { _id, status, createdAt } = await Prescription.create({ user: req.user._id, image: req.body, type });
  res.status(201).json({ _id, status, createdAt });
});

router.get('/waiting', admin, async (req, res) => res.json(await Prescription.find({ status: 'waiting' }).sort({ createdAt: 1 }).limit(50).populate('user', 'name email').lean()));

/** What an approval can be for. */
router.get('/medicines', admin, async (req, res) => res.json(await Product.find({ needsPrescription: true, isActive: true }).select('name').sort({ name: 1 }).lean()));

router.get('/:id/image', validate({ params: idParam }), async (req, res) => {
  const found = await Prescription.findById(req.valid.params.id).select('+image');
  if (!found || !(String(found.user) === String(req.user._id) || req.user.role === 'admin')) throw new AppError(404, 'We could not find that prescription.');
  res.type(found.type).send(found.image);
});

router.patch('/:id', admin, validate({ params: idParam, body: z.object({ approve: z.boolean(), note: z.string().trim().max(200).optional(), medicines: z.array(objectId).max(20).default([]) }).refine((v) => !v.approve || v.medicines.length, 'Choose the medicines on the prescription.') }), async (req, res) => {
  const { approve, note, medicines } = req.valid.body;
  if (approve && (await Product.countDocuments({ _id: { $in: medicines }, needsPrescription: true })) !== new Set(medicines).size) throw new AppError(400, 'Choose only medicines that need a prescription.');
  const found = await Prescription.findOneAndUpdate(
    { _id: req.valid.params.id, status: 'waiting' },
    { $set: { status: approve ? 'approved' : 'declined', note, ...(approve && { medicines, until: new Date(Date.now() + APPROVED_DAYS * 86_400_000) }) } },
    { returnDocument: 'after' },
  );
  if (!found) throw new AppError(409, 'This prescription has already been checked.');
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: approve ? 'prescription.approve' : 'prescription.decline', target: String(found.user) });
  await notify(found.user, approve ? `Your prescription is approved for ${APPROVED_DAYS} days.` : `Your prescription was not accepted.${note ? ` ${note}` : ''}`, '/health-hub');
  res.json(found);
});

router.delete('/:id', validate({ params: idParam }), async (req, res) => {
  await Prescription.deleteOne({ _id: req.valid.params.id, user: req.user._id });
  res.status(204).end();
});

module.exports = router;
