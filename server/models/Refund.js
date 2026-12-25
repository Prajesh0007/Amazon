const mongoose = require('mongoose');

/** Money on its way back. It is written down together with the cancellation, so a crash cannot lose it. */
const schema = new mongoose.Schema({
  _id: String, // Says what it is for, so the same thing is never refunded twice.
  payment: { type: String, required: true },
  amount: { type: Number, required: true, min: 1 },
  sentAt: { type: Date, default: null, index: true },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Refund', schema);
