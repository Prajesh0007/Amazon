const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['user', 'seller', 'captain', 'pharmacist', 'admin'];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  emailVerified: { type: Boolean, default: false },
  role: { type: String, enum: ROLES, default: 'user', index: true },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  // Raising this number signs the person out everywhere.
  tokenVersion: { type: Number, default: 0 },
  // Set once an authenticator app is connected. Admins can do nothing before that.
  twoStepAt: { type: Date },
  twoStep: { type: new mongoose.Schema({ secret: String, step: Number, backup: [String], tries: Number, until: Date, pending: String, pendingUntil: Date }, { _id: false }), select: false },
  phone: { type: String, trim: true, maxlength: 20 },
  // Few, and always read with the person, so they stay here. One of them is the usual address.
  addresses: [{ label: String, address: String, city: String, postalCode: String, country: { type: String, default: 'India' }, at: { lat: Number, lng: Number }, isDefault: { type: Boolean, default: false } }],
  family: [{ name: { type: String, maxlength: 40 } }], // Whose medicines this person looks after.
  places: [{ name: { type: String, maxlength: 30 }, address: String, lat: Number, lng: Number }], // Home, Work and the like, for rides.
  points: { type: Number, default: 0 }, // The balance, worth one rupee each. Below zero after returning something whose points were spent. PointsEntry says how it got there.
}, { timestamps: true });

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.virtual('usualAddress').get(function usualAddress() {
  return this.addresses.find((entry) => entry.isDefault);
});

// A captain's rating lives in its own record. This lets a booking read it along with their name.
userSchema.virtual('desk', { ref: 'Captain', localField: '_id', foreignField: 'user', justOne: true });

/** The only shape of a user that leaves the server. */
userSchema.methods.toPublic = function toPublic() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    emailVerified: this.emailVerified,
    role: this.role,
    twoStep: Boolean(this.twoStepAt),
    phone: this.phone || '',
    address: this.usualAddress || null,
    addresses: this.addresses.filter((entry) => !entry.isDefault),
    family: this.family,
    places: this.places,
    points: this.points,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
