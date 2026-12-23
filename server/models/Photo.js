const mongoose = require('mongoose');

/** A picture of something for sale. Anyone can see it. */
// shortcut: pictures live in MongoDB and share its 512 MB on the free plan, move them to file storage when that runs short.
const photoSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  image: { type: Buffer, required: true },
  bytes: { type: Number, required: true, index: true }, // Its size, so the total can be added up without reading the pictures.
  type: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

module.exports = mongoose.model('Photo', photoSchema);
