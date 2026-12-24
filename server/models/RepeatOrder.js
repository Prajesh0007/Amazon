const mongoose = require('mongoose');

/** Groceries ordered again every week until stopped. */
const repeatOrderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{ _id: false, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, qty: { type: Number, required: true }, choice: { type: String, default: '' } }],
  shippingAddress: { address: String, city: String, postalCode: String, country: String, at: { lat: Number, lng: Number } },
  phone: String,
  price: Number, // What the items came to last time.
  nextOn: { type: String, required: true, index: true }, // YYYY-MM-DD in India
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('RepeatOrder', repeatOrderSchema);
