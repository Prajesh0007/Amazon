const mongoose = require('mongoose');

const businessSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String },
  businessType: {
    type: String,
    enum: ['Restaurant', 'GroceryStore', 'Pharmacy', 'Warehouse', 'Stay', 'Ride', 'Hotel', 'HomeService'],
    required: true,
  },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  photo: { type: String },
  closed: { type: Boolean }, // The owner is not taking orders for now.
  review: { type: String, enum: ['waiting', 'declined'] }, // Hidden until an admin has looked at it. Empty once approved.
  reviewNote: { type: String, maxlength: 200 },
  paused: { type: Boolean }, // Hidden because its owner is suspended.
  rating: { type: Number, default: 0 },
  numReviews: { type: Number, default: 0 },
  isVerified: { type: Boolean, default: false },
  location: { address: String, city: String, coordinates: { lat: Number, lng: Number } },
  hours: { opens: Number, closes: Number }, // Hours of the day in India, for kitchens. Empty means always open.
  seats: { type: Number }, // For kitchens where people can also eat.
  avgDeliveryTime: { type: String, default: '30 mins' },
  avgCostForTwo: { type: Number },
  tags: [String],
}, { timestamps: true });

businessSchema.index({ businessType: 1, rating: -1 });
// One restaurant for each seller.
businessSchema.index({ owner: 1 }, { unique: true, partialFilterExpression: { owner: { $exists: true } } });

module.exports = mongoose.model('Business', businessSchema);
