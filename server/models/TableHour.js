const mongoose = require('mongoose');

/** How many seats of a kitchen are taken at one time. One row for each, so two people cannot take the last seats. */
const tableHourSchema = new mongoose.Schema({
  _id: String, // The kitchen and the time.
  taken: { type: Number, required: true },
  endsAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

module.exports = mongoose.model('TableHour', tableHourSchema);
