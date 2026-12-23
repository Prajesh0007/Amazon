const express = require('express');
const Notice = require('../models/Notice');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res) => {
  const [notices, unread] = await Promise.all([
    Notice.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20).select('-user').lean(),
    Notice.countDocuments({ user: req.user._id, readAt: null }),
  ]);
  res.json({ notices, unread });
});

router.post('/read', async (req, res) => {
  await Notice.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.status(204).end();
});

module.exports = router;
