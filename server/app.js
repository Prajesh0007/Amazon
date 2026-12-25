const express = require('express');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const env = require('./config/env');
const { runRepeats } = require('./services/repeats');
const mail = require('./services/mail');
const { connectDB, isConnected, dbProblem } = require('./config/db');
const llm = require('./services/ollamaService');
const { headers, corsPolicy, generalLimiter, requireDb } = require('./middleware/security');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { liveOffers } = require('./services/offers');
const demand = require('./services/demand');
const pay = require('./services/payments');

const app = express();

app.disable('x-powered-by');
// Exactly one proxy (Vercel) sits in front, so req.ip is the visitor and cannot be forged by a header.
app.set('trust proxy', 1);

app.use(headers);
app.use(corsPolicy);
// Its signature covers the exact bytes, so it is read before anything turns it into an object.
app.post('/api/pay/hook', express.text({ type: '*/*', limit: '64kb' }), async (req, res, next) => { await connectDB(); next(); }, requireDb, require('./routes/pay').hook);
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') app.use(morgan(env.isProduction ? ':method :url :status :response-time ms' : 'dev'));
app.use('/api', generalLimiter);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store'); // Most answers are personal. Nothing in between should keep a copy.
  next();
});

// Try to connect, but never fail the request here: browsing works without the database.
app.use('/api', async (req, res, next) => {
  if (await connectDB()) await demand.refresh().catch((error) => console.error('[demand]', error.message)); // Prices stay as they were counted last.
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: isConnected() ? 'connected' : env.mongoUri ? 'offline' : 'missing', problem: dbProblem(), catalogue: isConnected() ? 'live' : 'demo', signIn: isConnected() && Boolean(env.jwtSecret), aiWriting: llm.isAvailable(), email: mail.isOn(), payments: isConnected() && pay.enabled() });
});

app.use('/api/products', require('./routes/products'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/auth', requireDb, require('./routes/auth'));
app.use('/api/orders', requireDb, require('./routes/orders'));
app.use('/api/pay', requireDb, require('./routes/pay'));
app.use('/api/cart', requireDb, require('./routes/cart'));
app.use('/api/applications', requireDb, require('./routes/applications'));
app.use('/api/seller', requireDb, require('./routes/seller'));
app.use('/api/captain', requireDb, require('./routes/captain'));
app.use('/api/deliveries', requireDb, require('./routes/deliveries'));
app.use('/api/notices', requireDb, require('./routes/notices'));
app.use('/api/refills', requireDb, require('./routes/refills'));
app.use('/api/tables', requireDb, require('./routes/tables'));
app.use('/api/groups', requireDb, require('./routes/groups'));
app.use('/api/repeats', requireDb, require('./routes/repeats'));
// Called once a day by Vercel, which proves itself with a secret nobody else has.
app.get('/api/jobs/daily', requireDb, async (req, res) => {
  const given = Buffer.from(req.get('authorization') || '');
  const wanted = Buffer.from(`Bearer ${env.cronSecret}`);
  if (!env.cronSecret || given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return res.status(401).json({ message: 'Not allowed.' });
  if (pay.enabled()) await pay.sendRefunds();
  return res.json({ weeklyOrders: await runRepeats() });
});
app.use('/api/photos', requireDb, require('./routes/photos'));
app.use('/api/prescriptions', requireDb, require('./routes/prescriptions'));
app.use('/api/doses', requireDb, require('./routes/doses'));
app.use('/api/help', requireDb, require('./routes/help'));
app.get('/api/offers', requireDb, async (req, res) => res.json(await liveOffers()));
app.use('/api/admin', requireDb, require('./routes/admin'));

app.get('/', (req, res) => res.json({ message: 'The API is running. Start the website from the client folder.' }));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
