const mongoose = require('mongoose');

const SERVICE_TYPES = ['Shopping', 'Food', 'Grocery', 'Pharmacy', 'Stay', 'Ride', 'HomeService'];

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, maxlength: 4000 },
  price: { type: Number, required: true, min: 0 },
  category: { type: String, required: true, trim: true },
  subCategory: { type: String },
  brand: { type: String, trim: true },
  images: [{ type: String }],
  stock: { type: Number, default: 0, min: 0 }, // For stays this is the number of identical rooms.
  rating: { type: Number, default: 0, min: 0, max: 5 },
  numReviews: { type: Number, default: 0, min: 0 },
  manufacturer: { type: String, default: 'Unknown' },
  seller: {
    name: { type: String, default: 'Amazon Clone' },
    id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business' },
  aiSummary: {
    type: new mongoose.Schema({ summary: String, pros: [String], cons: [String], reviewCount: Number }, { _id: false }),
    default: undefined,
  },
  specifications: { type: Map, of: String },
  serviceType: { type: String, enum: SERVICE_TYPES, default: 'Shopping' },
  // Sizes, colours, spice: [{ name: 'Size', values: ['Regular', 'Large'], add: [0, 120] }]. They share one stock count.
  choices: { type: [{ _id: false, name: String, values: [String], add: { type: [Number], default: undefined } }], default: undefined },
  needsPrescription: { type: Boolean },
  // People to tell when it is back in stock. Never part of a public answer.
  waiting: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: undefined, select: false },
  isActive: { type: Boolean, default: true }, // Removed listings are hidden, so old orders still link to them.
  isBestSeller: { type: Boolean, default: false },
  timeToDeliver: { type: String, default: '2 to 4 days' },
  // Food
  isVeg: { type: Boolean },
  ingredients: { type: [String], default: undefined },
  cookingTime: { type: Number },
  // Stay and ride
  amenities: { type: [String], default: undefined },
  place: { type: String },
  maxGuests: { type: Number },
  hasAC: { type: Boolean },
  perKm: { type: Number, min: 0 },
}, { timestamps: true });

// Each index matches one of the queries the site really runs.
productSchema.index({ serviceType: 1, isActive: 1, category: 1, price: 1 });
productSchema.index({ serviceType: 1, isActive: 1, rating: -1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ 'seller.id': 1, createdAt: -1 });
productSchema.index({ business: 1 });

module.exports = mongoose.model('Product', productSchema);
module.exports.SERVICE_TYPES = SERVICE_TYPES;
