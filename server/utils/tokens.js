const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');
const Session = require('../models/Session');

const COOKIE = 'rt';
const DAY = 86_400_000;
// Two tabs can refresh at the same moment. Reuse within this window is treated as that, not theft.
const REUSE_GRACE_MS = 30_000;

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

const requireSecret = () => {
  if (!env.jwtSecret) throw new AppError(503, 'Sign-in is not set up on this server yet.');
};

const signAccessToken = (user) => {
  requireSecret();
  return jwt.sign({ tv: user.tokenVersion || 0 }, env.jwtSecret, {
    subject: String(user._id),
    algorithm: 'HS256',
    issuer: 'amazon-clone',
    audience: 'web',
    expiresIn: `${env.accessTokenMinutes}m`,
  });
};

const verifyAccessToken = (token) => {
  requireSecret();
  return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'], issuer: 'amazon-clone', audience: 'web' });
};

const cookieOptions = () => ({
  httpOnly: true, // Scripts on the page can never read it.
  secure: env.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
  maxAge: env.refreshTokenDays * DAY,
});

const setRefreshCookie = (res, token) => res.cookie(COOKIE, token, cookieOptions());
const clearRefreshCookie = (res) => {
  const { maxAge, ...options } = cookieOptions();
  res.clearCookie(COOKIE, options);
};

async function startSession(user, req, family = crypto.randomUUID()) {
  const token = crypto.randomBytes(48).toString('base64url');
  await Session.create({
    user: user._id,
    family,
    tokenHash: hash(token), // A leaked database cannot be used to sign in.
    userAgent: String(req.get('user-agent') || '').slice(0, 200),
    expiresAt: new Date(Date.now() + env.refreshTokenDays * DAY),
  });
  return token;
}

/** Swaps a refresh token for a new one. An old token turning up again ends every session in its family. */
async function rotateSession(token, req) {
  if (typeof token !== 'string' || token.length < 40) return null;
  const now = new Date();
  const current = await Session.findOneAndUpdate(
    { tokenHash: hash(token), usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
  ).populate('user');

  if (current) {
    if (!current.user || current.user.status !== 'active') return null;
    return { user: current.user, token: await startSession(current.user, req, current.family) };
  }

  const used = await Session.findOne({ tokenHash: hash(token) }).populate('user');
  if (!used || !used.user || used.user.status !== 'active' || !used.usedAt) return null;
  if (now - used.usedAt <= REUSE_GRACE_MS) {
    return { user: used.user, token: await startSession(used.user, req, used.family) };
  }
  await Session.deleteMany({ family: used.family });
  return null;
}

async function endSession(token) {
  if (typeof token !== 'string') return;
  const session = await Session.findOne({ tokenHash: hash(token) });
  if (session) await Session.deleteMany({ family: session.family });
}

const familyOf = async (token) => (typeof token === 'string' ? (await Session.findOne({ tokenHash: hash(token) }).lean())?.family : undefined);

const endAllSessions = (userId) => Session.deleteMany({ user: userId });

module.exports = {
  COOKIE, signAccessToken, verifyAccessToken, setRefreshCookie, clearRefreshCookie, startSession, rotateSession, endSession, endAllSessions, familyOf,
};
