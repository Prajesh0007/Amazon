const mongoose = require('mongoose');

/** Between a guest and the host of one booking. Nobody else can read it. */
const stayMessageSchema = new mongoose.Schema({
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // Who wrote it.
  from: { type: String, enum: ['guest', 'host'], required: true },
  text: { type: String, required: true, maxlength: 1000 },
  at: { type: Date, default: Date.now },
}, { versionKey: false });

stayMessageSchema.index({ booking: 1, at: 1 });
stayMessageSchema.index({ user: 1 });

module.exports = mongoose.model('StayMessage', stayMessageSchema);
