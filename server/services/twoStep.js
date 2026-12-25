const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');

/*
 * The six digits an authenticator app shows (TOTP, RFC 6238). The app and the server share a secret,
 * and both work out the same digits from it and the time, so nothing is sent to the phone.
 */
const STEP_MS = 30_000;
const TRIES = 5;
const LOCK_MS = 15 * 60_000;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32 = (bytes) => [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('').match(/.{5}/g).map((bits) => LETTERS[parseInt(bits, 2)]).join('');
const newSecret = () => crypto.randomBytes(20);
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Kept encrypted, so a copy of the database alone cannot make codes.
const key = () => crypto.createHash('sha256').update(`two-step:${env.jwtSecret}`).digest();
const seal = (secret) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
};
const unseal = (sealed) => {
  const all = Buffer.from(sealed, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), all.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]);
};
/** After JWT_SECRET is changed the kept secret cannot be read any more. Then only backup codes work. */
const readable = (sealed) => { try { return unseal(sealed); } catch { return newSecret(); } };

const codeAt = (secret, step) => {
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', secret).update(time).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};
/** Which half minute this code belongs to. One either side counts, for a phone whose clock is a little off. */
const stepOf = (secret, code) => {
  const now = Math.floor(Date.now() / STEP_MS);
  return [now, now - 1, now + 1].find((step) => crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code)));
};

const wrong = () => new AppError(401, 'That code is not right. Use the newest one in your app.');

/** Accepts a code from the app or a backup code, each only once. Throws if it is wrong. */
async function useCode(user, input) {
  const code = input.replace(/[\s-]/g, '').toUpperCase();
  // The try is counted before the code is looked at, so many guesses at the same moment are no way round the limit.
  const free = { _id: user, $or: [{ 'twoStep.until': null }, { 'twoStep.until': { $lt: new Date() } }] };
  const found = await User.findOneAndUpdate(free, { $inc: { 'twoStep.tries': 1 } }, { returnDocument: 'after' }).select('+twoStep').lean();
  if (found?.twoStep.tries > TRIES) await User.updateOne({ _id: user }, { $set: { 'twoStep.until': new Date(Date.now() + LOCK_MS), 'twoStep.tries': 0 } });
  if (!found || found.twoStep.tries > TRIES) throw new AppError(429, 'Too many wrong codes. Wait 15 minutes and try again.');

  if (/^\d{6}$/.test(code)) {
    const step = stepOf(readable(found.twoStep.secret), code);
    // Only a later code than the last one counts, so one that somebody saw being typed is worth nothing.
    const used = step && (await User.updateOne({ _id: user, 'twoStep.step': { $lt: step } }, { $set: { 'twoStep.step': step, 'twoStep.tries': 0 } }));
    if (!used?.modifiedCount) throw wrong();
    return;
  }
  const used = await User.updateOne({ _id: user, 'twoStep.backup': hash(code) }, { $pull: { 'twoStep.backup': hash(code) }, $set: { 'twoStep.tries': 0 } });
  if (!used.modifiedCount) throw wrong();
}

/** Makes a secret for a new phone. The old one keeps working until the new one is confirmed. */
async function begin(user) {
  const secret = newSecret();
  await User.updateOne({ _id: user._id }, { $set: { 'twoStep.pending': seal(secret), 'twoStep.pendingUntil': new Date(Date.now() + LOCK_MS) } });
  return { secret: base32(secret), link: `otpauth://totp/Melon:${encodeURIComponent(user.email)}?secret=${base32(secret)}&issuer=Melon` };
}

/** Turns it on once the phone has shown a right code. Answers with the backup codes, which are never shown again. */
async function confirm(user, code) {
  const { twoStep } = await User.findById(user._id).select('+twoStep').lean();
  if (!twoStep?.pending || twoStep.pendingUntil < new Date()) throw new AppError(409, 'This set-up has run out. Start again.');
  const step = stepOf(readable(twoStep.pending), code);
  if (!step) throw new AppError(400, 'That code is not right. Use the newest one in your app.');
  const backup = Array.from({ length: 8 }, () => base32(crypto.randomBytes(10)));
  const done = await User.updateOne({ _id: user._id, 'twoStep.pending': twoStep.pending }, { $set: { twoStepAt: new Date(), twoStep: { secret: twoStep.pending, step, tries: 0, backup: backup.map(hash) } }, $inc: { tokenVersion: 1 } });
  if (!done.modifiedCount) throw new AppError(409, 'This set-up has run out. Start again.');
  return backup.map((one) => one.match(/.{4}/g).join('-'));
}

module.exports = { useCode, begin, confirm, codeAt, STEP_MS };
