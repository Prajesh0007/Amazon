const mongoose = require('mongoose');

/** A list people name themselves, such as "Every Sunday". */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 40 },
  items: [{ _id: false, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, qty: { type: Number, default: 1 }, choice: { type: String, default: '' } }],
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('ShoppingList', schema);
