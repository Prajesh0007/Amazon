const cors = require('cors');
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const env = require('../config/env');
const { isConnected } = require('../config/db');
const AppError = require('../utils/AppError');
const MongoRateStore = require('../utils/MongoRateStore');

// The API only ever returns JSON, so nothing it sends should be able to load or run anything.
const headers = helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'same-site' },
});

// The site and the API share an origin, so other origins get no CORS headers unless listed.
const corsPolicy = cors({ origin: env.allowedOrigins.length ? env.allowedOrigins : false, credentials: true, maxAge: 600 });

const limiter = ({ minutes, limit, message, prefix, keyGenerator, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator: keyGenerator || ((req) => ipKeyGenerator(req.ip)),
    // Serverless instances do not share memory, so sensitive limits are counted in MongoDB.
    store: prefix ? new MongoRateStore(prefix) : undefined,
    passOnStoreError: true,
    handler: (req, res) => res.status(429).json({ message }),
  });

const generalLimiter = limiter({ minutes: 1, limit: 240, message: 'Too many requests. Wait a minute and try again.' });

// Failed sign-ins are counted per address and email together, so guessing one person's
// password is slow, and an attacker cannot lock the real owner out from elsewhere.
const signInLimiter = limiter({
  minutes: 15,
  limit: 8,
  prefix: 'signin',
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.email || '').toLowerCase().slice(0, 120)}`,
  message: 'Too many attempts. Wait 15 minutes and try again.',
});

const accountLimiter = limiter({ minutes: 60, limit: 20, prefix: 'account', message: 'Too many new accounts from this network. Try again later.' });
const mailLimiter = limiter({ minutes: 60, limit: 5, prefix: 'mail', message: 'That is enough emails for now. Try again in an hour.' });
const writeLimiter = limiter({ minutes: 1, limit: 30, prefix: 'write', message: 'That was a lot at once. Wait a minute and try again.' });
const aiLimiter = limiter({ minutes: 1, limit: 15, prefix: 'ai', message: 'ShopBot needs a short break. Try again in a minute.' });
const placeLimiter = limiter({ minutes: 1, limit: 60, prefix: 'place', message: 'Address search needs a short break. Try again in a minute.' });

/** Everything except browsing needs the database. */
const requireDb = (req, res, next) => {
  if (isConnected()) return next();
  return next(new AppError(503, 'Accounts, orders and bookings are offline right now. You can still browse the catalogue.'));
};

module.exports = { headers, corsPolicy, generalLimiter, signInLimiter, accountLimiter, mailLimiter, writeLimiter, aiLimiter, placeLimiter, requireDb };
