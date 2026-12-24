const mongoose = require('mongoose');

/** One medicine on someone's daily checklist. `taken` holds "2026-12-24 morning" for the last two weeks. */
const doseSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 60 },
  who: { type: mongoose.Schema.Types.ObjectId, default: null }, // Someone in the family, or empty for the person themself.
  times: [{ type: String, enum: ['morning', 'noon', 'evening', 'night'] }],
  taken: [String],
}, { versionKey: false });

module.exports = mongoose.model('Dose', doseSchema);
