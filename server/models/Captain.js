const mongoose = require('mongoose');

/** What only a captain has. The rating is worked out from their bookings and kept here so lists stay quick. */
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  onDuty: { type: Boolean, default: false },
  place: { lat: Number, lng: Number, at: Date }, // Where they wait for rides, if they share it.
  skills: { type: [String], default: ['Ride'] }, // 'Ride', or kinds of home help. An admin agrees to each.
  rating: { type: Number, default: 0 },
  numRatings: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Captain', schema);
