const mongoose = require('mongoose');

const ORDER_STATUSES = ['Placed', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled', 'Returned'];
// Which status may follow which. Anything else is refused.
const ORDER_FLOW = {
  Placed: ['Packed', 'Cancelled'],
  Packed: ['Out for delivery', 'Cancelled'],
  'Out for delivery': ['Delivered'],
  Delivered: [],
  Cancelled: [],
  Returned: [], // Reached only by accepting a return request.
};

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Name, image and price are copied at the time of purchase, so later edits do not change old orders.
  orderItems: [{
    _id: false,
    name: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    image: { type: String },
    choice: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 },
    serviceType: { type: String },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    tax: { type: Number }, // Of the whole line, after its share of any offer.
    gone: { type: String, enum: ['cancelled', 'returned'] }, // Taken out later. The totals below leave it out.
    prescription: { type: mongoose.Schema.Types.ObjectId, ref: 'Prescription' }, // The one whose packs this line used.
  }],
  shippingAddress: {
    address: { type: String, required: true },
    city: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, required: true },
    at: { lat: Number, lng: Number }, // The door on the map, if the customer marked it.
  },
  courier: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // The delivery partner who accepted it. Empty means the shop or the town brings it.
  courierPay: { type: Number }, // What they earned, tip included.
  courierCash: { type: Number }, // What they took at the door for the town.
  driverAt: { lat: Number, lng: Number, at: Date }, // Where whoever brings it is, while they share it.
  cell: { type: String }, // The H3 hexagon of the shop it is collected from.
  readyAt: { type: Date }, // When the kitchen says it is packed.
  acceptedAt: { type: Date }, // When the restaurant or shop said yes.

  phone: { type: String }, // Ten digits, for whoever brings it.
  pin: { type: String }, // The customer reads it out at the door, so nothing is marked delivered that did not arrive.
  pinMisses: { type: Number, default: 0 },
  cashWith: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // The seller who brought it and took the cash. Empty when the town did.
  refunded: { type: Number, default: 0 },
  paymentMethod: { type: String, enum: ['Cash on delivery', 'Online'], required: true },
  payment: { id: String, method: String, _id: false }, // The bank's side of it, for orders paid online.
  itemsPrice: { type: Number, required: true, min: 0 },
  taxPrice: { type: Number, required: true, min: 0 },
  shippingPrice: { type: Number, required: true, min: 0 },
  tipPrice: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  offer: { type: String },
  pointsUsed: { type: Number, default: 0, min: 0 },
  pointsEarned: { type: Number, default: 0, min: 0 },
  gift: { message: { type: String, maxlength: 150 } },
  giftPrice: { type: Number, default: 0, min: 0 },
  eta: { type: Date },
  note: { type: String, maxlength: 200 },
  slot: { type: Date }, // The start of a two-hour delivery time. Empty means as soon as possible.
  returnRequest: { reason: String, items: { type: [Number], default: undefined }, at: Date, status: { type: String, enum: ['asked', 'accepted', 'declined'] } },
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
// A code works once per person, even if two orders arrive together. Cancelling frees it.
orderSchema.index({ user: 1, offer: 1 }, { unique: true, partialFilterExpression: { offer: { $type: 'string' } } });
// And once per phone number, so a new account does not get it again.
orderSchema.index({ phone: 1, offer: 1 }, { unique: true, partialFilterExpression: { offer: { $type: 'string' }, phone: { $type: 'string' } } });
orderSchema.index({ slot: 1 }, { sparse: true });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ status: 1, cell: 1 });
orderSchema.index({ courier: 1, status: 1 }, { sparse: true });
orderSchema.index({ 'orderItems.seller': 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
module.exports.ORDER_FLOW = ORDER_FLOW;
