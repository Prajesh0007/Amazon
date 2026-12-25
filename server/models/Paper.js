const mongoose = require('mongoose');

/** A photo of a licence, registration, PAN card or trade certificate. Only its owner can add it and only an admin can open it. It is deleted as soon as the admin has decided. */
const KINDS = ['licence', 'rc', 'pan', 'selfie', 'certificate'];
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: KINDS, required: true },
  image: { type: Buffer, required: true, select: false },
  bytes: { type: Number, required: true },
  type: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 60 * 86_400 } }, // Forgotten if nobody ever applied with it.
}, { versionKey: false });
schema.index({ user: 1, kind: 1 }, { unique: true });

module.exports = mongoose.model('Paper', schema);
module.exports.KINDS = KINDS;
