const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Product = require('../models/Product');
const Session = require('../models/Session');
const EmailLink = require('../models/EmailLink');
const mail = require('../services/mail');
const Order = require('../models/Order');
const Photo = require('../models/Photo');
const Booking = require('../models/Booking');
const SavedItem = require('../models/SavedItem');
const crypto = require('crypto');
const env = require('../config/env');
const { priced } = require('../services/pricing');
const { balance } = require('../services/payouts');
const AppError = require('../utils/AppError');
const { validate, z, spot, objectId, text, idParam } = require('../middleware/validate');
const { protect, admin } = require('../middleware/authMiddleware');
const { signInLimiter, accountLimiter, mailLimiter, writeLimiter } = require('../middleware/security');
const tokens = require('../utils/tokens');
const twoStep = require('../services/twoStep');
const AuditLog = require('../models/AuditLog');

const router = express.Router();

const COMMON = new Set(['12345678', '123456789', '1234567890', 'qwertyuiop', 'iloveyou', '11111111']);

const email = z.string({ error: 'Enter your email.' }).trim().toLowerCase().max(160).pipe(z.email('Enter a valid email, like name@example.com.'));
const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(8, 'Use at least 8 characters for your password.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'That password is too long. Use up to 72 characters.')
  .refine((value) => !COMMON.has(value.toLowerCase()) && !/^(admin)?password\d*$/i.test(value), 'That password is easy to guess. Choose another one.');

const secondCode = z.string().trim().min(6, 'Enter the 6 digits in your app.').max(24);

const addressSchema = z.object({
  address: text(4, 200, 'The street address'),
  city: text(2, 80, 'The city'),
  postalCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code.'),
  country: z.string().trim().max(60).default('India'),
  at: spot.optional(), // The door on the map.
});

// Compared against when an email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-such-account', 12);

const respondSignedIn = async (res, req, user, status = 200) => {
  const accessToken = tokens.signAccessToken(user);
  tokens.setRefreshCookie(res, await tokens.startSession(user, req));
  res.status(status).json({ user: user.toPublic(), accessToken });
};

/**
 * The refresh cookie is sent automatically, so these routes also ask for a header that
 * another website cannot add without this server's permission.
 */
const sameSiteOnly = (req, res, next) => {
  if (req.get('x-app') === 'web') return next();
  return next(new AppError(403, 'This request did not come from the app.'));
};

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const LINKS = {
  verify: { hours: 48, page: '/verify', subject: 'Confirm your email', say: 'Open this link to confirm that this email is yours. It works for two days.' },
  reset: { hours: 1, page: '/reset', subject: 'Choose a new password', say: 'Someone asked for a new password for your account. If it was you, open this link within an hour. If not, ignore this email: nothing has changed.' },
};
/** Emails a link that works once. A newer link of the same kind replaces the older one. */
const sendLink = async (user, kind) => {
  if (!mail.isOn()) return;
  const { hours, page, subject, say } = LINKS[kind];
  const token = crypto.randomBytes(32).toString('base64url');
  await EmailLink.deleteMany({ user: user._id, kind });
  await EmailLink.create({ user: user._id, kind, tokenHash: hash(token), expiresAt: new Date(Date.now() + hours * 3_600_000) });
  // After the # the token stays in the browser, so it is never written to a server log.
  await mail.sendMail(user.email, subject, `Hello ${user.name},\n\n${say}\n\n${env.siteUrl}${page}#${token}`);
};
/** Uses a link up. Two clicks at once: only one gets it. */
const useLink = async (token, kind) => {
  const link = await EmailLink.findOneAndDelete({ tokenHash: hash(token), kind, expiresAt: { $gt: new Date() } }).lean();
  if (!link) throw new AppError(400, 'This link has already been used or has run out. Ask for a new one.');
  return link.user;
};
const token = z.string().min(20, 'This link is not complete. Open it again from your email.').max(100);

/** The answer and its timing are the same whether or not the email has an account. */
router.post('/forgot', mailLimiter, validate({ body: z.object({ email }) }), async (req, res) => {
  if (!mail.isOn()) throw new AppError(503, 'Email is not set up on this site yet. Write to the help desk from another account.');
  const send = async () => {
    const user = await User.findOne({ email: req.valid.body.email, status: 'active' });
    if (user) await sendLink(user, 'reset');
  };
  const wait = new Promise((done) => { setTimeout(done, process.env.NODE_ENV === 'test' ? 0 : 2500); });
  await Promise.race([Promise.all([send(), wait]), new Promise((done) => { setTimeout(done, 9000); })]);
  res.status(204).end();
});

router.post('/reset', signInLimiter, validate({ body: z.object({ token, password: newPassword }) }), async (req, res) => {
  const user = await User.findById(await useLink(req.valid.body.token, 'reset')).select('+password');
  if (!user || user.status !== 'active') throw new AppError(400, 'This link has already been used or has run out. Ask for a new one.');
  user.password = req.valid.body.password;
  user.emailVerified = true; // Opening the link proves it.
  user.tokenVersion += 1;
  await user.save();
  await tokens.endAllSessions(user._id); // Whoever was signed in before is signed out.
  res.status(204).end();
});

router.post('/verify', signInLimiter, validate({ body: z.object({ token }) }), async (req, res) => {
  await User.updateOne({ _id: await useLink(req.valid.body.token, 'verify') }, { $set: { emailVerified: true } });
  res.status(204).end();
});

router.post('/verify/send', protect, mailLimiter, async (req, res) => {
  if (!req.user.emailVerified) await sendLink(req.user, 'verify');
  res.status(204).end();
});

router.post('/register', accountLimiter, validate({ body: z.object({ name: text(2, 80, 'Your name'), email, password: newPassword }) }), async (req, res) => {
  const { name, email: address, password } = req.valid.body;
  if (await User.exists({ email: address })) throw new AppError(409, 'An account with this email already exists. Sign in instead.');
  const user = await User.create({ name, email: address, password });
  await sendLink(user, 'verify');
  await respondSignedIn(res, req, user, 201);
});

router.post('/login', signInLimiter, validate({ body: z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200), code: secondCode.optional() }) }), async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email }).select('+password');
  const matches = await bcrypt.compare(req.valid.body.password, user ? user.password : DUMMY_HASH);
  if (!user || !matches) throw new AppError(401, 'That email and password do not match.');
  if (user.status !== 'active') throw new AppError(403, 'This account is suspended. Contact support.');
  // ADMIN_EMAIL makes the first admin, and only the first, so it can never give the role back to someone who lost it.
  if (env.adminEmail && user.email === env.adminEmail && user.role === 'user' && !(await User.exists({ role: 'admin' }))) {
    user.role = 'admin';
    await user.save();
  }
  if (user.twoStepAt) {
    if (!req.valid.body.code) return res.json({ needsCode: true });
    await twoStep.useCode(user._id, req.valid.body.code);
  }
  return respondSignedIn(res, req, user);
});

/** Connects an authenticator app, or a new phone. Moving to a new phone needs a code from the old one, or a backup code. */
router.post('/two-step/start', protect, admin, signInLimiter, validate({ body: z.object({ password: z.string().min(1, 'Enter your password.').max(200), code: secondCode.optional() }) }), async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.valid.body.password))) throw new AppError(400, 'That password is not right.');
  if (user.twoStepAt) {
    if (!req.valid.body.code) throw new AppError(400, 'Enter a code from your app, or a backup code.');
    await twoStep.useCode(user._id, req.valid.body.code).catch((error) => { throw error.status === 401 ? new AppError(400, error.message) : error; });
  }
  res.json(await twoStep.begin(user));
});

router.post('/two-step/confirm', protect, admin, signInLimiter, validate({ body: z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits in your app.') }) }), async (req, res) => {
  const backup = await twoStep.confirm(req.user, req.valid.body.code);
  await tokens.endAllSessions(req.user._id); // Whoever signed in without a code is signed out.
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'account.two-step', target: String(req.user._id) });
  const user = await User.findById(req.user._id);
  const accessToken = tokens.signAccessToken(user);
  tokens.setRefreshCookie(res, await tokens.startSession(user, req));
  res.json({ user: user.toPublic(), accessToken, backup });
});

router.post('/refresh', sameSiteOnly, async (req, res) => {
  const session = await tokens.rotateSession(req.cookies[tokens.COOKIE], req);
  if (!session) {
    tokens.clearRefreshCookie(res);
    // 200 with no user: a visitor who never signed in is normal, not an error.
    return res.json({ user: null, accessToken: null });
  }
  tokens.setRefreshCookie(res, session.token);
  return res.json({ user: session.user.toPublic(), accessToken: tokens.signAccessToken(session.user) });
});

router.post('/logout', sameSiteOnly, async (req, res) => {
  await tokens.endSession(req.cookies[tokens.COOKIE]);
  tokens.clearRefreshCookie(res);
  res.status(204).end();
});

router.get('/me', protect, (req, res) => res.json({ user: req.user.toPublic() }));

router.patch(
  '/me',
  protect,
  validate({
    body: z.object({
      name: text(2, 80, 'Your name').optional(),
      phone: z.string().trim().regex(/^(\+?[\d\s-]{8,18})?$/, 'Enter a valid phone number.').optional(),
      address: addressSchema.optional(),
    }),
  }),
  async (req, res) => {
    const { address, ...rest } = req.valid.body;
    Object.assign(req.user, rest);
    if (address && req.user.usualAddress) Object.assign(req.user.usualAddress, { at: undefined, ...address }); // A new address does not keep the old door.
    else if (address) req.user.addresses.push({ ...address, label: 'Usual', isDefault: true });
    await req.user.save();
    res.json({ user: req.user.toPublic() });
  },
);

router.post(
  '/password',
  protect,
  signInLimiter,
  validate({ body: z.object({ currentPassword: z.string().min(1, 'Enter your current password.').max(200), newPassword }) }),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(req.valid.body.currentPassword))) throw new AppError(400, 'Your current password is not right.');
    user.password = req.valid.body.newPassword;
    user.tokenVersion += 1;
    await user.save();
    await tokens.endAllSessions(user._id); // Signs out every other device.
    await respondSignedIn(res, req, user);
  },
);

router.post('/logout-all', protect, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  await tokens.endAllSessions(req.user._id);
  tokens.clearRefreshCookie(res);
  res.status(204).end();
});

router.post('/addresses', protect, validate({ body: addressSchema.extend({ label: text(2, 30, 'The name') }) }), async (req, res) => {
  if (req.user.addresses.filter((entry) => !entry.isDefault).length >= 5) throw new AppError(409, 'You can keep up to 5 addresses. Remove one first.');
  req.user.addresses.push(req.valid.body);
  await req.user.save();
  res.status(201).json({ user: req.user.toPublic() });
});

router.delete('/addresses/:id', protect, validate({ params: idParam }), async (req, res) => {
  req.user.addresses.pull(req.valid.params.id);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

/** The people whose medicines someone looks after. */
router.post('/family', protect, validate({ body: z.object({ name: text(2, 40, 'The name') }) }), async (req, res) => {
  if (req.user.family.length >= 6) throw new AppError(409, 'You can look after up to 6 people. Remove one first.');
  req.user.family.push(req.valid.body);
  await req.user.save();
  res.status(201).json({ user: req.user.toPublic() });
});

/** Their checklist goes with them. Prescriptions stay, because orders may rest on them. */
router.delete('/family/:id', protect, validate({ params: idParam }), async (req, res) => {
  const { id } = req.valid.params;
  req.user.family.pull(id);
  await req.user.save();
  await mongoose.model('Dose').deleteMany({ user: req.user._id, who: id });
  res.json({ user: req.user.toPublic() });
});

/** Places for rides. */
router.post('/places', protect, validate({ body: z.object({ name: text(2, 30, 'The name'), address: text(2, 160, 'The place'), lat: z.number().min(6).max(38), lng: z.number().min(68).max(98) }) }), async (req, res) => {
  if (req.user.places.length >= 6) throw new AppError(409, 'You can keep up to 6 places. Remove one first.');
  req.user.places.push(req.valid.body);
  await req.user.save();
  res.status(201).json({ user: req.user.toPublic() });
});

router.delete('/places/:id', protect, validate({ params: idParam }), async (req, res) => {
  req.user.places.pull(req.valid.params.id);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

/** Everything the site keeps about this person, in one file. */
router.get('/export', protect, async (req, res) => {
  const user = req.user._id;
  const mine = (name, hide = '') => mongoose.model(name).find({ user }).select(`-user -__v ${hide}`).lean();
  const [orders, bookings, reviews, questions, reminders, medicines, prescriptions, help, savedItems, lists, points, stayMessages, tables] = await Promise.all([mine('Order', '-idempotencyKey'), mine('Booking', '-captain -captainAt'), mine('Review'), mine('Question'), mine('Refill'), mine('Dose'), mine('Prescription'), mine('Ticket'), mine('SavedItem'), mine('ShoppingList'), mine('PointsEntry'), mine('StayMessage'), mine('Table')]);
  res.attachment('my-town-data.json').json({ account: req.user.toPublic(), orders, bookings, reviews, questions, reminders, medicines, prescriptions, help, savedItems, lists, points, stayMessages, tables });
});

/** Deletes what is personal. Past orders stay for the shops' books, without a name on them. */
router.post('/delete', protect, signInLimiter, validate({ body: z.object({ password: z.string().min(1, 'Enter your password.').max(200) }) }), async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.valid.body.password))) throw new AppError(400, 'That password is not right.');
  if (user.role === 'admin') throw new AppError(409, 'An admin account cannot be deleted here. Ask another admin to change your role first.');
  // Both desks are asked, because a debt stays when a role is taken away.
  const owed = -(await Promise.all(['captain', 'seller'].map((kind) => balance(kind, user._id)))).reduce((sum, amount) => sum + Math.min(0, amount), 0);
  if (owed) throw new AppError(409, `You still have ₹${owed.toLocaleString('en-IN')} to hand over to the town. Settle it first, then delete your account.`);
  const listings = await Product.find({ seller: user._id }).distinct('_id');
  const open = { $or: [{ user: user._id }, { captain: user._id }, { helper: user._id, helperDone: null }, { service: { $in: listings } }], status: { $in: ['Pending', 'Confirmed', 'Arriving', 'In-Progress'] }, 'dates.checkOut': { $not: { $lt: new Date() } }, $nor: [{ status: 'Pending', scheduledFor: { $lt: new Date() } }] };
  if ((await Order.exists({ $or: [{ user: user._id }, { courier: user._id }, { 'orderItems.seller': user._id }], status: { $in: ['Placed', 'Packed', 'Out for delivery'] } })) || (await Booking.exists(open))) {
    throw new AppError(409, 'Something is still on its way. Finish or cancel your open orders and bookings first.');
  }
  // Guests keep their tables, so an owner stays until they have eaten.
  const restaurant = await mongoose.model('Business').findOne({ owner: user._id }).select('_id').lean();
  if (restaurant && (await mongoose.model('Table').exists({ kitchen: restaurant._id, status: 'Booked', at: { $gt: new Date() } }))) throw new AppError(409, 'Guests have booked tables at your restaurant. Wait until they have come, then delete your account.');
  if (restaurant) await mongoose.model('Business').updateOne({ _id: restaurant._id }, { $set: { paused: true }, $unset: { owner: 1 } });
  await require('./tables').leaveTables(user._id); // Loaded here because that file needs this one's neighbours.
  await Promise.all(['Cart', 'Refill', 'Dose', 'Notice', 'Prescription', 'Ticket', 'RoleApplication', 'Paper', 'SavedItem', 'ShoppingList', 'StockAlert', 'PointsEntry', 'Captain', 'EmailLink', 'RepeatOrder', 'StayMessage', 'Table'].map((name) => mongoose.model(name).deleteMany({ user: user._id })));
  await Order.updateMany({ user: user._id }, { $set: { shippingAddress: { address: 'Removed', city: 'Removed', postalCode: 'Removed', country: 'India' } }, $unset: { note: 1, gift: 1, phone: 1 } });
  await Booking.updateMany({ user: user._id }, { $unset: { address: 1, at: 1, problem: 1, photos: 1, shareCode: 1, pickupLocation: 1, dropLocation: 1 } });
  await Product.updateMany({ seller: user._id }, { $set: { isActive: false }, $unset: { review: 1 } });
  await Photo.deleteMany({ owner: user._id });
  Object.assign(user, { name: 'Deleted account', email: `deleted-${user._id}@deleted.invalid`, password: crypto.randomBytes(32).toString('hex'), status: 'suspended', phone: undefined, family: [], places: [], addresses: [], points: 0 });
  user.tokenVersion += 1;
  await user.save();
  await tokens.endAllSessions(user._id);
  tokens.clearRefreshCookie(res);
  res.status(204).end();
});

/** Where this account is signed in. The family id cannot be used to sign in. */
router.get('/sessions', protect, async (req, res) => {
  const here = await tokens.familyOf(req.cookies[tokens.COOKIE]);
  const rows = await Session.find({ user: req.user._id, usedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
  const newest = [...new Map(rows.reverse().map((row) => [row.family, row])).values()].reverse();
  res.json(newest.map(({ family, userAgent, createdAt }) => ({ id: family, userAgent, lastSeen: createdAt, here: family === here })));
});

router.delete('/sessions/:family', protect, validate({ params: z.object({ family: z.uuid() }) }), async (req, res) => {
  await Session.deleteMany({ user: req.user._id, family: req.valid.params.family });
  res.status(204).end();
});

const readWishlist = async (user) => {
  const saved = await SavedItem.find({ user: user._id }).sort({ _id: 1 }).populate('product').lean();
  return saved.filter((item) => item.product?.isActive).map((item) => ({ product: priced(item.product), list: item.list, price: item.price }));
};

router.get('/wishlist', protect, async (req, res) => res.json({ items: await readWishlist(req.user) }));

router.put(
  '/wishlist',
  protect,
  writeLimiter,
  validate({ body: z.object({ items: z.array(z.object({ product: objectId, list: text(1, 40, 'The list name').default('General') })).max(200, 'A wishlist can hold up to 200 items.') }) }),
  async (req, res) => {
    const unique = [...new Map(req.valid.body.items.map((item) => [item.product, item])).values()];
    const prices = new Map((await Product.find({ _id: { $in: unique.map((item) => item.product) } }).select('price').lean()).map((p) => [String(p._id), p.price]));
    const real = unique.filter((item) => prices.has(item.product));
    const user = req.user._id;
    // The price is only written the first time, so a later drop can be shown.
    await SavedItem.bulkWrite([
      { deleteMany: { filter: { user, product: { $nin: real.map((item) => item.product) } } } },
      ...real.map(({ product, list }) => ({ updateOne: { filter: { user, product }, update: { $set: { list }, $setOnInsert: { price: prices.get(product) } }, upsert: true } })),
    ]);
    res.json({ items: await readWishlist(req.user) });
  },
);

module.exports = router;
module.exports.addressSchema = addressSchema;
/** The id of someone in this person's family, or null for the person themself. */
module.exports.inFamily = (user, who) => {
  if (!who) return null;
  if (!user.family.id(who)) throw new AppError(400, 'Choose someone from your list.');
  return who;
};
