const mongoose = require('mongoose');

/** A table someone has kept at a kitchen, for two hours. */
const tableSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kitchen: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  at: { type: Date, required: true },
  guests: { type: Number, required: true, min: 1 },
  phone: { type: String, required: true },
  requestKey: { type: String }, // Made by the form, so the same request sent twice is one table.
  status: { type: String, enum: ['Booked', 'Cancelled'], default: 'Booked' },
}, { timestamps: true, versionKey: false });

tableSchema.index({ user: 1, at: -1 });
tableSchema.index({ status: 1, at: 1 });

module.exports = mongoose.model('Table', tableSchema);
