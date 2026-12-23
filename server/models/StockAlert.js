const mongoose = require('mongoose');

/** Someone to tell when a sold-out item is back. Removed once they are told. */
const schema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, versionKey: false });

schema.index({ product: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('StockAlert', schema);
