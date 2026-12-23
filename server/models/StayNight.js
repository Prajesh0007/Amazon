const mongoose = require('mongoose');

/**
 * How many rooms of a stay are taken on one night. The unique index makes "take the last room"
 * a single atomic step, so two people cannot both get it.
 */
const stayNightSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  night: { type: String, required: true }, // YYYY-MM-DD
  booked: { type: Number, default: 0, min: 0 },
}, { versionKey: false });

stayNightSchema.index({ product: 1, night: 1 }, { unique: true });

module.exports = mongoose.model('StayNight', stayNightSchema);
