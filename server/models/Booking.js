const mongoose = require('mongoose');

const BOOKING_STATUSES = ['Pending', 'Confirmed', 'Arriving', 'In-Progress', 'Completed', 'Cancelled'];
// What a captain may do next with a job they have accepted.
const CAPTAIN_FLOW = { Confirmed: 'Arriving', Arriving: 'In-Progress', 'In-Progress': 'Completed' };

const place = { address: String, lat: Number, lng: Number };

const bookingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  serviceName: { type: String, required: true },
  image: { type: String },
  captain: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  bookingType: { type: String, enum: ['Ride', 'Stay', 'HomeService'], required: true },
  status: { type: String, enum: BOOKING_STATUSES, default: 'Pending' },
  statusHistory: [{ _id: false, status: String, at: { type: Date, default: Date.now } }],
  // Ride
  pickupLocation: place,
  dropLocation: place,
  distanceKm: { type: Number },
  // Stay
  dates: { checkIn: Date, checkOut: Date },
  nights: { type: Number },
  guests: { type: Number },
  // Home service
  scheduledFor: { type: Date },
  address: { type: String },
  totalPrice: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid'], default: 'Unpaid' },
  completedAt: { type: Date },
}, { timestamps: true });

bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ status: 1, bookingType: 1, createdAt: 1 });
bookingSchema.index({ captain: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.CAPTAIN_FLOW = CAPTAIN_FLOW;
