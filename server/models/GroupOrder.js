const mongoose = require('mongoose');

/** Friends choosing dishes for one order. Whoever has the code can join. The host checks out and pays. */
const groupOrderSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, qty: { type: Number, required: true }, choice: { type: String, default: '' } }],
  open: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 86_400 } },
}, { versionKey: false });

module.exports = mongoose.model('GroupOrder', groupOrderSchema);
