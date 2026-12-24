const express = require('express');
const crypto = require('crypto');
const Photo = require('../models/Photo');
const AppError = require('../utils/AppError');
const inTurn = require('../utils/inTurn');
const { readPicture, pictureType, checkSpace } = require('../utils/picture');
const { validate, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');

const router = express.Router();
const SHOP_ROLES = ['seller', 'admin'];

router.post('/', protect, writeLimiter, readPicture, async (req, res) => {
  const type = pictureType(req.body, 'Choose a JPEG, PNG or WebP picture.');
  const shop = SHOP_ROLES.includes(req.user.role);
  const limit = shop ? 150 : 10;
  await checkSpace(Photo, shop ? 200 : 100, { shop });
  const _id = crypto.randomBytes(12).toString('hex');
  await inTurn([`user:${req.user._id}`], async (session) => {
    if ((await Photo.countDocuments({ owner: req.user._id }).session(session)) >= limit) throw new AppError(409, `You can keep up to ${limit} pictures.`);
    await Photo.create([{ _id, shop, owner: req.user._id, image: req.body, bytes: req.body.length, type }], { session });
  });
  res.status(201).json({ url: `/api/photos/${_id}` });
});

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const photo = await Photo.findById(req.valid.params.id);
  if (!photo) throw new AppError(404, 'That picture is gone.');
  // A picture never changes under its address, so browsers may keep it.
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type(photo.type).send(photo.image);
});

module.exports = router;
