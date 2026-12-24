const express = require('express');
const AppError = require('./AppError');

/** The first bytes say what a file really is, whatever its name or header claims. */
const kindOf = (file) => {
  if (file.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (file.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (file.subarray(0, 4).toString() === 'RIFF' && file.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
};

const readPicture = express.raw({ type: 'image/*', limit: '1mb' });
/** What kind of picture was sent, or an error in plain words. */
const pictureType = (body, message) => {
  const type = Buffer.isBuffer(body) ? kindOf(body) : null;
  if (!type) throw new AppError(400, message);
  return type;
};

/** Pictures share the database with orders and sign-ups, so they stop well before it is full (512 MB on the free plan). */
const checkSpace = async (Model, megabytes, which = {}) => {
  const [used] = await Model.aggregate([{ $match: which }, { $group: { _id: null, bytes: { $sum: '$bytes' } } }]);
  if ((used?.bytes || 0) < megabytes * 1_000_000) return;
  console.error(`[space] ${Model.modelName} pictures have reached ${megabytes} MB`);
  throw new AppError(503, 'There is no room for new pictures right now. Everything else works as usual.');
};

module.exports = { readPicture, pictureType, checkSpace };
