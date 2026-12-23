const mongoose = require('mongoose');
const AppError = require('./AppError');

/** Runs database steps that must all happen or not at all. Pass the session on to every one of them. */
const atomically = (work) =>
  mongoose.connection.transaction(work).catch((error) => {
    if (/replica set/i.test(error.message)) throw new AppError(503, 'Orders need MongoDB to run as a replica set. The README says how.');
    throw error;
  });

module.exports = atomically;
