const mongoose = require('mongoose');

/** An order someone is paying for online. It is placed only once the bank has the money. */
const schema = new mongoose.Schema({
  _id: String, // Razorpay's name for it.
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: mongoose.Schema.Types.Mixed, required: true }, // The checkout, as it was sent.
  prices: { type: Map, of: Number, required: true }, // Held while they pay, even if prices change meanwhile.
  amount: { type: Number, required: true },
  state: { type: String, enum: ['open', 'placed', 'refunded'], default: 'open' },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
}, { timestamps: true, versionKey: false });
// Checkouts nobody paid for are forgotten after a week.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 86_400, partialFilterExpression: { state: 'open' } });

module.exports = mongoose.model('Payment', schema);
