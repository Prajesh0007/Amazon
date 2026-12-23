const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);
// Without a connection, fail at once instead of queueing queries for ten seconds.
mongoose.set('bufferCommands', false);

const RETRY_AFTER_MS = 15_000;

let pending = null;
let lastFailure = 0;

/**
 * Connects once and shares the connection between requests. On a serverless platform the
 * module survives between invocations, so this also stops each request opening its own pool.
 * After a failure it answers immediately for a few seconds instead of making everyone wait.
 */
async function connectDB() {
  if (mongoose.connection.readyState === 1) return true;
  if (!env.mongoUri) return false;
  if (!pending) {
    if (Date.now() - lastFailure < RETRY_AFTER_MS) return false;
    pending = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 4000, maxPoolSize: 10 })
      .then(() => true)
      .catch((error) => {
        lastFailure = Date.now();
        console.error('[db] connection failed:', error.message);
        return false;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

const isConnected = () => mongoose.connection.readyState === 1;

module.exports = { connectDB, isConnected };
