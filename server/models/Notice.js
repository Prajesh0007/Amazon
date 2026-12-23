const mongoose = require('mongoose');

/** One line under the bell. Old ones delete themselves. */
const noticeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true },
  link: String,
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 60 * 86_400 } },
}, { versionKey: false });

noticeSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notice', noticeSchema);
