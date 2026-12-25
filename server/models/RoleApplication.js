const mongoose = require('mongoose');

/** Selling and driving are granted by an admin. Nobody can give themselves a role. */
const roleApplicationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['seller', 'captain'], required: true },
  businessName: { type: String, required: true, maxlength: 80 },
  skills: { type: [String], default: undefined },
  papers: { pan: String, licence: String, licenceUntil: String, rc: String, _id: false }, // In full until the decision, then only the last four characters.
  panPrint: { type: String, select: false },
  reason: { type: String, maxlength: 200 }, // Why it was declined.
  note: { type: String, maxlength: 500 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  decidedAt: { type: Date },
}, { timestamps: true });

roleApplicationSchema.index({ status: 1, createdAt: 1 });
roleApplicationSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

// The same PAN cannot stand behind two partners.
roleApplicationSchema.index({ panPrint: 1 }, { unique: true, partialFilterExpression: { panPrint: { $type: 'string' }, status: { $in: ['pending', 'approved'] } } });

module.exports = mongoose.model('RoleApplication', roleApplicationSchema);
