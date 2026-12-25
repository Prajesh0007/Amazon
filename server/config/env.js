require('dotenv').config({ quiet: true });
const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret && !isProduction) {
  // Local convenience only: a random secret per process, so nothing guessable ever ships.
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn('[config] JWT_SECRET is not set. Using a temporary one: sign-ins end when the server restarts.');
}
if (jwtSecret && jwtSecret.length < 32) {
  console.warn('[config] JWT_SECRET is shorter than 32 characters. Replace it with a long random value.');
}

const list = (value) => (value || '').split(',').map((item) => item.trim()).filter(Boolean);

// Vercel saves the MongoDB Atlas address as MONGODB_URI, with a prefix in front if one was typed when it was connected.
const prefixed = Object.keys(process.env).find((name) => name.endsWith('_MONGODB_URI'));
// It comes before MONGO_URI, so an old address left in the settings cannot hide the connected database.
const mongoName = ['MONGODB_URI', prefixed, 'MONGO_URI'].find((name) => process.env[name]);

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongoName,
  mongoUri: process.env[mongoName] || (isProduction ? '' : 'mongodb://localhost:27017/shopdb'),
  // Always this database on the server, whatever the address says. An earlier version of the site left accounts with
  // publicly known passwords in the others, and they must never be able to sign in here.
  dbName: process.env.NODE_ENV === 'test' ? undefined : 'town',
  jwtSecret,
  // Browsers on other origins may call the API only if they are listed here.
  allowedOrigins: list(process.env.CLIENT_ORIGIN),
  accessTokenMinutes: 15,
  refreshTokenDays: 14,
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  // Email, through Resend. Without a key the site works and simply sends none.
  resendKey: process.env.RESEND_API_KEY || '',
  resendUrl: 'https://api.resend.com/emails',
  mailFrom: process.env.MAIL_FROM || '',
  // Links in emails use this and never the address of the request, which a visitor could fake.
  siteUrl: (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:5173')).replace(/\/$/, ''),
  // How often the circle of partners who see a new job grows by two rings of hexagons. With 0 everyone sees it at once.
  ringSeconds: Number(process.env.RING_SECONDS ?? 60),
  // Home visits are given to the best professional nearby. Off only in tests about other things.
  autoAssign: process.env.AUTO_ASSIGN !== 'off',
  // Online payment, through Razorpay. Without both, the site takes cash only.
  razorpayId: process.env.RAZORPAY_KEY_ID || '',
  razorpaySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayHook: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  razorpayUrl: 'https://api.razorpay.com/v1',
  cronSecret: process.env.CRON_SECRET || '', // Vercel sends it with the daily job.
  ollamaUrl: process.env.OLLAMA_BASE_URL || '',
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5',
};
