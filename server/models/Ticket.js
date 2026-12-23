const mongoose = require('mongoose');

/** A conversation with the help desk. */
const ticketSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  subject: { type: String, required: true, maxlength: 80 },
  messages: [{ _id: false, from: { type: String, enum: ['customer', 'team'] }, text: { type: String, maxlength: 1000 }, at: { type: Date, default: Date.now } }],
  open: { type: Boolean, default: true },
}, { timestamps: true, versionKey: false });

ticketSchema.index({ user: 1, updatedAt: -1 });
ticketSchema.index({ open: 1, updatedAt: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
