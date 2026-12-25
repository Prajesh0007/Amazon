const mongoose = require('mongoose');

const SERVICE_TYPES = ['Shopping', 'Food', 'Grocery', 'Pharmacy', 'Stay', 'Ride', 'HomeService'];

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, maxlength: 4000 },
  price: { type: Number, required: true, min: 0 },
  cost: { type: Number, min: 0, select: false }, // What the town paid for one. Only the admin sees it, to work out the profit.
  category: { type: String, required: true, trim: true },
  brand: { type: String, trim: true },
  images: [{ type: String }],
  stock: { type: Number, default: 0, min: 0 }, // For stays this is the number of identical rooms.
  rating: { type: Number, default: 0, min: 0, max: 5 },
  numReviews: { type: Number, default: 0, min: 0 },
  seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Empty for what the town's own shops sell.
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business' },
  aiSummary: {
    type: new mongoose.Schema({ summary: String, pros: [String], cons: [String], reviewCount: Number }, { _id: false }),
    default: undefined,
  },
  specifications: { type: Map, of: String },
  serviceType: { type: String, enum: SERVICE_TYPES, default: 'Shopping' },
  // Sizes, colours, spice: [{ name: 'Size', values: ['Regular', 'Large'], add: [0, 120] }]. They share one stock count.
  choices: { type: [{ _id: false, name: String, values: [String], add: { type: [Number], default: undefined } }], default: undefined },
  // Stock of each combination, like 'M, Navy', when a seller counts them apart. `stock` is then their sum.
  variants: { type: [{ _id: false, choice: String, stock: { type: Number, min: 0 } }], default: undefined },
  needsPrescription: { type: Boolean },
  // A seller's listing is off sale until an admin has looked at it. Empty once approved.
  review: { type: String, enum: ['waiting', 'declined'] },
  paused: { type: Boolean }, // Hidden because its seller is suspended. Comes back with them.
  reviewNote: { type: String, maxlength: 200 },
  isActive: { type: Boolean, default: true }, // Removed listings are hidden, so old orders still link to them.
  isBestSeller: { type: Boolean, default: false },
  timeToDeliver: { type: String, default: '2 to 4 days' },
  // Food. No list means nobody has said, which is not the same as none.
  allergens: { type: [String], default: undefined },
  kcal: { type: Number, min: 0 }, // One serving, about.
  protein: { type: Number, min: 0 }, // Grams.
  // Medicine: what is in it and how much there is. Cheaper ones are offered only once a pharmacist has checked both.
  salt: { type: String },
  units: { type: Number },
  saltChecked: { type: Boolean },
  at: { type: new mongoose.Schema({ lat: Number, lng: Number }, { _id: false }), default: undefined }, // About where a stay is.
  guaranteeDays: { type: Number }, // A free visit if the problem comes back in this time.
  // Medicine: what to know before taking it, and where that was read.
  safety: { type: new mongoose.Schema({ notes: [String], source: String }, { _id: false }), default: undefined },
  isVeg: { type: Boolean },
  ingredients: { type: [String], default: undefined },
  cookingTime: { type: Number },
  // Stay and ride
  amenities: { type: [String], default: undefined },
  place: { type: String },
  maxGuests: { type: Number },
  hasAC: { type: Boolean },
  rules: { type: String, maxlength: 600 },
  checkInHour: { type: Number, min: 0, max: 23 },
  directions: { type: String, maxlength: 600, select: false }, // Only for guests who have booked.
  cancelDays: { type: Number, min: 0, max: 14 }, // A stay can be cancelled until this many days before check-in.
  blocked: { type: [String], default: undefined }, // Nights the host keeps free, YYYY-MM-DD.
  perKm: { type: Number, min: 0 },
}, { timestamps: true });

// Each index matches one of the queries the site really runs.
productSchema.index({ serviceType: 1, isActive: 1, category: 1, price: 1 });
productSchema.index({ serviceType: 1, isActive: 1, rating: -1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ seller: 1, createdAt: -1 });
productSchema.index({ business: 1 });
productSchema.index({ review: 1, updatedAt: 1 }, { partialFilterExpression: { review: { $exists: true } } });

module.exports = mongoose.model('Product', productSchema);
module.exports.SERVICE_TYPES = SERVICE_TYPES;
