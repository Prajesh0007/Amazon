const mongoose = require('mongoose');

/** One thing on someone's wishlist. */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  list: { type: String, default: 'General', maxlength: 40 },
  price: Number, // What it cost when it was saved, to show a price drop.
}, { timestamps: true, versionKey: false });

schema.index({ user: 1, product: 1 }, { unique: true });

module.exports = mongoose.model('SavedItem', schema);
