const mongoose = require('mongoose');

/** Something people have to take turns at: one person's bookings, one delivery time, the rooms of one place. */
const turnSchema = new mongoose.Schema({
  _id: String,
  n: Number,
  until: { type: Date, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

module.exports = mongoose.model('Turn', turnSchema);
