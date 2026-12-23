const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Product = require('../models/Product');
const Session = require('../models/Session');
const AppError = require('../utils/AppError');
const { validate, z, objectId, text, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { signInLimiter, accountLimiter, writeLimiter } = require('../middleware/security');
const tokens = require('../utils/tokens');

const router = express.Router();

const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyuiop', 'iloveyou', 'adminpassword123', '11111111']);

const email = z.string({ error: 'Enter your email.' }).trim().toLowerCase().max(160).pipe(z.email('Enter a valid email, like name@example.com.'));
const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(8, 'Use at least 8 characters for your password.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'That password is too long. Use up to 72 characters.')
  .refine((value) => !COMMON.has(value.toLowerCase()), 'That password is easy to guess. Choose another one.');

const addressSchema = z.object({
  address: text(4, 200, 'The street address'),
  city: text(2, 80, 'The city'),
  postalCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code.'),
  country: z.string().trim().max(60).default('India'),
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

router.post('/register', accountLimiter, validate({ body: z.object({ name: text(2, 80, 'Your name'), email, password: newPassword }) }), async (req, res) => {
  const { name, email: address, password } = req.valid.body;
  if (await User.exists({ email: address })) throw new AppError(409, 'An account with this email already exists. Sign in instead.');
  const user = await User.create({ name, email: address, password });
  await respondSignedIn(res, req, user, 201);
});

router.post('/login', signInLimiter, validate({ body: z.object({ email, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) }) }), async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email }).select('+password');
  const matches = await bcrypt.compare(req.valid.body.password, user ? user.password : DUMMY_HASH);
  if (!user || !matches) throw new AppError(401, 'That email and password do not match.');
  if (user.status !== 'active') throw new AppError(403, 'This account is suspended. Contact support.');
  await respondSignedIn(res, req, user);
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
    Object.assign(req.user, req.valid.body);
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
  if (req.user.addresses.length >= 5) throw new AppError(409, 'You can keep up to 5 addresses. Remove one first.');
  req.user.addresses.push(req.valid.body);
  await req.user.save();
  res.status(201).json({ user: req.user.toPublic() });
});

router.delete('/addresses/:id', protect, validate({ params: idParam }), async (req, res) => {
  req.user.addresses.pull(req.valid.params.id);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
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
  await user.populate('wishlist.product');
  return user.wishlist.filter((item) => item.product?.isActive).map((item) => ({ product: item.product, list: item.list, price: item.price }));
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
    const before = new Map(req.user.wishlist.map((item) => [String(item.product), item.price]));
    req.user.wishlist = unique.filter((item) => prices.has(item.product)).map((item) => ({ ...item, price: before.get(item.product) ?? prices.get(item.product) }));
    await req.user.save();
    res.json({ items: await readWishlist(req.user) });
  },
);

module.exports = router;
module.exports.addressSchema = addressSchema;
