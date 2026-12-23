const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['user', 'seller', 'captain', 'admin'];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'user', index: true },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  // Raising this number signs the person out everywhere.
  tokenVersion: { type: Number, default: 0 },
  onDuty: { type: Boolean, default: false },
  phone: { type: String, trim: true, maxlength: 20 },
  address: { address: String, city: String, postalCode: String, country: { type: String, default: 'India' } },
  addresses: [{ label: String, address: String, city: String, postalCode: String }],
  points: { type: Number, default: 0, min: 0 }, // One point is worth one rupee at checkout.
  lists: [{ name: { type: String, maxlength: 40 }, items: [{ _id: false, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' }, qty: Number, choice: { type: String, default: '' } }] }],
  // How passengers and customers rated a captain.
  rating: { type: Number, default: 0 },
  numRatings: { type: Number, default: 0 },
  wishlist: [{
    _id: false,
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    list: { type: String, default: 'General', maxlength: 40 },
    price: Number, // What it cost when it was saved, to show a price drop.
  }],
}, { timestamps: true });

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

/** The only shape of a user that leaves the server. */
userSchema.methods.toPublic = function toPublic() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone || '',
    address: this.address?.address ? this.address : null,
    addresses: this.addresses,
    points: this.points,
    onDuty: this.onDuty,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
