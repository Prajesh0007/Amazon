const express = require('express');
const Photo = require('../models/Photo');
const AppError = require('../utils/AppError');
const { readPicture, pictureType, checkSpace } = require('../utils/picture');
const { validate, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { writeLimiter } = require('../middleware/security');

const router = express.Router();
const LIMIT = { seller: 150, admin: 150 };

router.post('/', protect, writeLimiter, readPicture, async (req, res) => {
  const type = pictureType(req.body, 'Choose a JPEG, PNG or WebP picture.');
  const limit = LIMIT[req.user.role] || 30;
  if ((await Photo.countDocuments({ owner: req.user._id })) >= limit) throw new AppError(409, `You can keep up to ${limit} pictures.`);
  await checkSpace(Photo, 300);
  const { _id } = await Photo.create({ owner: req.user._id, image: req.body, bytes: req.body.length, type });
  res.status(201).json({ url: `/api/photos/${_id}` });
});

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const photo = await Photo.findById(req.valid.params.id);
  if (!photo) throw new AppError(404, 'That picture is gone.');
  // A picture never changes under its address, so browsers may keep it.
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type(photo.type).send(photo.image);
});

module.exports = router;
