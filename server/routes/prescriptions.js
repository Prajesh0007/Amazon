const express = require('express');
const crypto = require('crypto');
const Prescription = require('../models/Prescription');
const Product = require('../models/Product');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const { notify } = require('../services/notices');
const { validate, z, objectId, idParam } = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { readPicture, pictureType, checkSpace } = require('../utils/picture');
const { writeLimiter } = require('../middleware/security');

const { inFamily } = require('./auth');

const router = express.Router();
router.use(protect);

const CHECKERS = ['pharmacist', 'admin'];
const checker = requireRole(...CHECKERS);

const APPROVED_DAYS = 90;
router.get('/', async (req, res) => res.json(await Prescription.find({ user: req.user._id }).sort({ createdAt: -1 }).populate('medicines.product', 'name').lean()));

router.post('/', writeLimiter, validate({ query: z.object({ who: objectId.optional() }) }), readPicture, async (req, res) => {
  const who = inFamily(req.user, req.valid.query.who);
  const type = pictureType(req.body, 'Choose a photo of your prescription: a JPEG, PNG or WebP picture.');
  if ((await Prescription.countDocuments({ user: req.user._id, status: 'waiting' })) >= 3) throw new AppError(409, 'Three prescriptions are already waiting. We will look at those first.');
  await checkSpace(Prescription, 100);
  const { _id, status, createdAt } = await Prescription.create({ user: req.user._id, who, image: req.body, bytes: req.body.length, print: crypto.createHash('sha256').update(req.body).digest('hex'), type });
  res.status(201).json({ _id, status, createdAt });
});

// shortcut: notices the same file, not a new photo of the same paper. Compare the pictures themselves if that starts to happen.
router.get('/waiting', checker, async (req, res) => {
  const waiting = await Prescription.find({ status: 'waiting' }).sort({ createdAt: 1 }).limit(50).select('+print').populate('user', 'name email family').lean();
  const twins = await Prescription.find({ print: { $in: waiting.map((item) => item.print).filter(Boolean) } }).select('+print').lean();
  res.json(waiting.map(({ print, user, who, ...item }) => ({ ...item, user: user && { name: user.name, email: user.email }, patient: user?.family?.find(({ _id }) => String(_id) === String(who))?.name, sentBefore: twins.filter((other) => print && other.print === print && String(other._id) !== String(item._id)).length })));
});

/** What an approval can be for. */
router.get('/medicines', checker, async (req, res) => res.json(await Product.find({ needsPrescription: true, isActive: true }).select('name').sort({ name: 1 }).lean()));

/** Medicines with their ingredient. Only a pharmacist's tick lets the site call two of them the same. */
router.get('/ingredients', checker, async (req, res) => res.json(await Product.find({ salt: { $exists: true }, isActive: true }).select('name salt units price saltChecked').sort({ salt: 1, price: 1 }).lean()));

router.put('/ingredients/:id', checker, validate({ params: idParam, body: z.object({ checked: z.boolean() }) }), async (req, res) => {
  const medicine = await Product.findOneAndUpdate({ _id: req.valid.params.id, salt: { $exists: true } }, { $set: { saltChecked: req.valid.body.checked } });
  if (!medicine) throw new AppError(404, 'We could not find that medicine.');
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'medicine.ingredient', target: String(medicine._id), detail: `${medicine.name}: ${req.valid.body.checked ? 'checked' : 'not checked'}` });
  res.status(204).end();
});

router.get('/:id/image', validate({ params: idParam }), async (req, res) => {
  const found = await Prescription.findById(req.valid.params.id).select('+image');
  if (!found || !(String(found.user) === String(req.user._id) || CHECKERS.includes(req.user.role))) throw new AppError(404, 'We could not find that prescription.');
  res.type(found.type).send(found.image);
});

router.patch('/:id', checker, validate({ params: idParam, body: z.object({ approve: z.boolean(), note: z.string().trim().max(200).optional(), medicines: z.array(z.object({ product: objectId, packs: z.number().int().min(1, 'Allow at least one pack.').max(20, 'Allow up to 20 packs.') })).max(20).default([]) }).refine((v) => !v.approve || v.medicines.length, 'Choose the medicines on the prescription.') }), async (req, res) => {
  const { approve, note, medicines } = req.valid.body;
  const ids = medicines.map(({ product }) => product);
  if (approve && (new Set(ids).size !== ids.length || (await Product.countDocuments({ _id: { $in: ids }, needsPrescription: true })) !== ids.length)) throw new AppError(400, 'Choose only medicines that need a prescription.');
  const found = await Prescription.findOneAndUpdate(
    { _id: req.valid.params.id, status: 'waiting', user: { $ne: req.user._id } }, // Nobody checks their own.
    { $set: { status: approve ? 'approved' : 'declined', note, ...(approve && { medicines: medicines.map((line) => ({ ...line, left: line.packs })), until: new Date(Date.now() + APPROVED_DAYS * 86_400_000) }) } },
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
