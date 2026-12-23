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

module.exports = { readPicture, pictureType };
