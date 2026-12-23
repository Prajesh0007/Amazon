const mongoose = require('mongoose');

/** A photo of a prescription. Only its owner and an admin can open it, and it deletes itself after half a year. */
const prescriptionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  image: { type: Buffer, required: true, select: false },
  type: { type: String, required: true },
  status: { type: String, enum: ['waiting', 'approved', 'declined'], default: 'waiting' },
  note: { type: String, maxlength: 200 },
  medicines: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }], // What the pharmacist read on it. Nothing else may be ordered with it.
  until: { type: Date }, // An approval lasts this long.
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 180 * 86_400 } },
}, { versionKey: false });

prescriptionSchema.index({ user: 1, createdAt: -1 });
prescriptionSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model('Prescription', prescriptionSchema);
