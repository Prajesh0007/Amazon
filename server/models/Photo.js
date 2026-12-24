const mongoose = require('mongoose');

/** A picture of something for sale. Anyone can see it. */
// shortcut: pictures live in MongoDB and share its 512 MB on the free plan, move them to file storage when that runs short.
const photoSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  image: { type: Buffer, required: true },
  shop: { type: Boolean, default: false }, // From a seller. These have their own room, which customers cannot use up.
  bytes: { type: Number, required: true }, // Its size, so the total can be added up without reading the pictures.
  type: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

photoSchema.index({ shop: 1, bytes: 1 });

module.exports = mongoose.model('Photo', photoSchema);
