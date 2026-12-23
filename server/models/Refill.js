const mongoose = require('mongoose');

/** "Remind me to buy this again every 30 days." Ordering it moves the date on. */
const refillSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  everyDays: { type: Number, required: true },
  nextOn: { type: Date, required: true },
}, { versionKey: false });

refillSchema.index({ user: 1, product: 1 }, { unique: true });

module.exports = mongoose.model('Refill', refillSchema);
