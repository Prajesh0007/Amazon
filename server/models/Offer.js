const mongoose = require('mongoose');
const { SERVICE_TYPES } = require('./Product');

const offerSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  text: { type: String, required: true, maxlength: 120 },
  percent: { type: Number, required: true, min: 1, max: 80 },
  maxOff: { type: Number, required: true, min: 1 },
  minSpend: { type: Number, default: 0, min: 0 },
  serviceType: { type: String, enum: SERVICE_TYPES }, // Empty means every shop.
  endsAt: Date,
  active: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Offer', offerSchema);
