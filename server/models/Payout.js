const mongoose = require('mongoose');

/** One week settled with one person. The amount is kept as it was that day. Below zero means they paid the town. */
const payoutSchema = new mongoose.Schema({
  person: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['seller', 'captain'], required: true },
  week: { type: String, required: true }, // The Monday it starts on, YYYY-MM-DD.
  amount: { type: Number, required: true },
  settledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

payoutSchema.index({ person: 1, kind: 1, week: 1 }, { unique: true });

module.exports = mongoose.model('Payout', payoutSchema);
