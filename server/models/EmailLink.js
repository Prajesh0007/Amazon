const mongoose = require('mongoose');

/** A link sent by email. Only its hash is kept, it works once, and it deletes itself when it runs out. */
const emailLinkSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['verify', 'reset'], required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

module.exports = mongoose.model('EmailLink', emailLinkSchema);
