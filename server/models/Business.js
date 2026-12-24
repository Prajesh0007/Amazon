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

module.exports = mongoose.model('Business', businessSchema);
