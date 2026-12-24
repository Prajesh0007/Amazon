const mongoose = require('mongoose');

/** A photo of a prescription. Only its owner and an admin can open it, and it deletes itself after half a year. */
const prescriptionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  who: { type: mongoose.Schema.Types.ObjectId, default: null }, // Someone in the family, or empty for the person themself.
  image: { type: Buffer, required: true, select: false },
  bytes: { type: Number, required: true, index: true, select: false },
  print: { type: String, index: true, select: false }, // A hash of the file, to notice one sent before.
  type: { type: String, required: true },
  status: { type: String, enum: ['waiting', 'approved', 'declined'], default: 'waiting' },
  note: { type: String, maxlength: 200 },
  // What the pharmacist read on it, and how many packs may still be ordered. Nothing else can be ordered with it.
  medicines: [{ _id: false, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, packs: { type: Number, required: true, min: 1 }, left: { type: Number, required: true, min: 0 } }],
  until: { type: Date }, // An approval lasts this long.
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 180 * 86_400 } },
}, { versionKey: false });

prescriptionSchema.index({ user: 1, createdAt: -1 });
prescriptionSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model('Prescription', prescriptionSchema);
