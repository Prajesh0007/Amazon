const mongoose = require('mongoose');

/** One change to someone's town points. User.points is the running total of these. */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true }, // Below zero when points are spent or taken back.
  reason: { type: String, enum: ['earned', 'spent', 'returned', 'opening'], required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
}, { timestamps: true, versionKey: false });

schema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('PointsEntry', schema);
