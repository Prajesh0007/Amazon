const mongoose = require('mongoose');

/**
 * How many rooms of a stay are taken on one night. The unique index makes "take the last room"
 * a single atomic step, so two people cannot both get it.
 */
const stayNightSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  night: { type: String, required: true }, // YYYY-MM-DD
  booked: { type: Number, default: 0, min: 0 },
  endsAt: { type: Date, index: { expireAfterSeconds: 2 * 86_400 } }, // Nights that have passed delete themselves.
}, { versionKey: false });

stayNightSchema.index({ product: 1, night: 1 }, { unique: true });
stayNightSchema.index({ night: 1 }); // "Which places are full on these dates?"

module.exports = mongoose.model('StayNight', stayNightSchema);
