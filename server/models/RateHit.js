const mongoose = require('mongoose');

const rateHitSchema = new mongoose.Schema({
  _id: String,
  hits: { type: Number, default: 0 },
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } }, // MongoDB deletes finished windows itself.
}, { versionKey: false });

module.exports = mongoose.model('RateHit', rateHitSchema);
