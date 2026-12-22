const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  question: { type: String, required: true, maxlength: 500 },
  answer: { type: String, maxlength: 1000 },
  answeredBy: { type: String },
  isAnswered: { type: Boolean, default: false },
}, { timestamps: true });

questionSchema.index({ product: 1, createdAt: -1 });

module.exports = mongoose.model('Question', questionSchema);
