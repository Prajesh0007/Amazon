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
  stops: { type: [{ _id: false, ...place }], default: undefined }, // On the way, in order.
  rentHours: { type: Number }, // The vehicle and its captain for some hours, wherever the passenger likes.
  // Stay
  dates: { checkIn: Date, checkOut: Date },
  nights: { type: Number },
  guests: { type: Number },
  helper: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // The partner who meets the guests with the keys.
  helperDone: { type: Date },
  helperPay: { type: Number },
  cancelBy: { type: Date }, // The last moment a stay can be cancelled, as it was when booked.
  later: { type: Boolean, default: false },
  near: { type: [mongoose.Schema.Types.ObjectId], default: undefined }, // Captains close by, who see a ride first.
  nearUntil: { type: Date },
  pinMisses: { type: Number, default: 0 },
  skill: { type: String }, // What a home visit needs its worker to know.
  photos: { type: [String], default: undefined }, // Of the problem.
  extras: { type: [{ what: { type: String, maxlength: 80 }, price: Number, listed: Boolean, state: { type: String, enum: ['asked', 'agreed', 'refused'], default: 'asked' } }], default: undefined },
  extrasPrice: { type: Number, default: 0 }, // Agreed parts, already in the total. The worker keeps all of this.
  taxPrice: { type: Number, default: 0 },
  passedBy: { type: [mongoose.Schema.Types.ObjectId], default: undefined }, // Captains who gave this job up.
  shareCode: { type: String, index: { unique: true, sparse: true } }, // Lets family follow the trip.
  pin: { type: String }, // The passenger tells it to the captain, so nobody gets into the wrong car.
  captainAt: { lat: Number, lng: Number, at: Date }, // Only while the captain is on the way or driving.
  prefer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Offered to this captain first.
  // A home visit, or a ride booked for later
  scheduledFor: { type: Date },
  hours: { type: [Number], default: undefined }, // The hours, counted since 1970, that a planned job keeps its captain busy.
  problem: { type: String, maxlength: 300 },
  address: { type: String },
  at: { lat: Number, lng: Number }, // The door of a home visit, if the customer marked it.
  requestKey: { type: String }, // Made by the form, so the same request sent twice is one booking.
  guaranteeDays: { type: Number }, // As it was when booked.
  redoOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }, // A free visit, because the problem of that one came back.
  offer: { type: String },
  discount: { type: Number, default: 0, min: 0 }, // Already taken off the total. The town pays it, not the captain or host.
  totalPrice: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid'], default: 'Unpaid' },
  completedAt: { type: Date },
  rating: { type: Number, min: 1, max: 5, default: null },
}, { timestamps: true });

bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ status: 1, bookingType: 1, createdAt: 1 });
bookingSchema.index({ captain: 1, status: 1, createdAt: -1 });
// One ride at a time per passenger and per captain, even if two requests arrive together. Rides for later do not count.
bookingSchema.index({ user: 1 }, { name: 'one_ride_now', unique: true, partialFilterExpression: { bookingType: 'Ride', later: false, status: { $in: ['Pending', 'Confirmed', 'Arriving', 'In-Progress'] } } });
bookingSchema.index({ captain: 1 }, { name: 'one_ride_now_per_captain', unique: true, partialFilterExpression: { bookingType: 'Ride', later: false, status: { $in: ['Confirmed', 'Arriving', 'In-Progress'] } } });
// Planned jobs less than two hours apart share an hour, so one captain cannot hold both.
bookingSchema.index({ captain: 1, hours: 1 }, { name: 'one_job_an_hour', unique: true, partialFilterExpression: { hours: { $exists: true }, status: { $in: ['Confirmed', 'Arriving', 'In-Progress'] } } });

// A code works once per person. Cancelling frees it.
bookingSchema.index({ user: 1, offer: 1 }, { name: 'one_use_of_a_code', unique: true, partialFilterExpression: { offer: { $type: 'string' } } });

// One free visit for each job, even if the button is pressed twice.
bookingSchema.index({ redoOf: 1 }, { unique: true, partialFilterExpression: { redoOf: { $exists: true }, status: { $in: ['Pending', 'Confirmed', 'Arriving', 'In-Progress', 'Completed'] } } });

const hourOf = (time) => Math.floor(time / 3_600_000);

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.hourOf = hourOf;
module.exports.hoursOf = (time, count = 2) => Array.from({ length: count }, (_, i) => hourOf(time) + i);
module.exports.CAPTAIN_FLOW = CAPTAIN_FLOW;
