const mongoose = require('mongoose');

const ORDER_STATUSES = ['Placed', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled'];
// Which status may follow which. Anything else is refused.
const ORDER_FLOW = {
  Placed: ['Packed', 'Cancelled'],
  Packed: ['Out for delivery', 'Cancelled'],
  'Out for delivery': ['Delivered'],
  Delivered: [],
  Cancelled: [],
};

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Name, image and price are copied at the time of purchase, so later edits do not change old orders.
  orderItems: [{
    _id: false,
    name: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    image: { type: String },
    price: { type: Number, required: true, min: 0 },
    serviceType: { type: String },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  }],
  shippingAddress: {
    address: { type: String, required: true },
    city: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, required: true },
  },
  paymentMethod: { type: String, enum: ['Cash on delivery'], required: true },
  itemsPrice: { type: Number, required: true, min: 0 },
  taxPrice: { type: Number, required: true, min: 0 },
  shippingPrice: { type: Number, required: true, min: 0 },
  tipPrice: { type: Number, default: 0, min: 0 },
  totalPrice: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ORDER_STATUSES, default: 'Placed' },
  statusHistory: [{ _id: false, status: String, at: { type: Date, default: Date.now } }],
  isPaid: { type: Boolean, default: false },
  paidAt: { type: Date },
  deliveredAt: { type: Date },
  // Sent by the browser once per checkout, so a double click or a retry cannot order twice.
  idempotencyKey: { type: String, required: true },
}, { timestamps: true });

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ 'orderItems.seller': 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
module.exports.ORDER_FLOW = ORDER_FLOW;
