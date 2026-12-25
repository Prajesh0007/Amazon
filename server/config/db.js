const mongoose = require('mongoose');
const crypto = require('crypto');
const env = require('./env');

mongoose.set('strictQuery', true);
// Without a connection, fail at once instead of queueing queries for ten seconds.
mongoose.set('bufferCommands', false);

const RETRY_AFTER_MS = 15_000;
const SCHEMA = '10'; // Raise this when migrate.js has something new to do.

let pending = null;
let lastFailure = 0;
let prepared = false;
let problem;

/** Enough for the owner to fix it, without the address or the user name. */
const reason = ({ name, message }) => {
  if (name === 'MongoParseError') return 'the address is not valid';
  if (/ENOTFOUND|ENODATA|querySrv/.test(message)) return 'no server has that address';
  return /auth/i.test(message) ? 'the user name or password was refused' : 'the server did not answer';
};

/** A brand new database gets the sample shops and, if none was set, a secret of its own to sign people in with. */
async function prepare() {
  // Loaded here because both need a connection, and the seed script itself uses this file.
  const Setting = require('../models/Setting');
  const Product = require('../models/Product');
  if (!env.jwtSecret) {
    const keep = () => Setting.findOneAndUpdate({ _id: 'jwt' }, { $setOnInsert: { value: crypto.randomBytes(48).toString('hex') } }, { upsert: true, returnDocument: 'after' }).lean();
    env.jwtSecret = (await keep().catch(keep)).value; // Two servers starting together: the second one reads the first one's.
  }
  if (process.env.NODE_ENV !== 'test' && !(await Product.estimatedDocumentCount())) console.log('[db] new database, sample shops loaded', await require('../seed')());
  if ((await Setting.findById('schema').lean())?.value !== SCHEMA) {
    console.log('[db] records moved to the new design', await require('../migrate')());
    if (process.env.NODE_ENV !== 'test') await require('../seed')(); // New facts about the sample items. Stock and ratings stay as they are.
    await Setting.updateOne({ _id: 'schema' }, { $set: { value: SCHEMA } }, { upsert: true });
  }
  prepared = true;
}

/**
 * Connects once and shares the connection between requests. On a serverless platform the
 * module survives between invocations, so this also stops each request opening its own pool.
 * After a failure it answers immediately for a few seconds instead of making everyone wait.
 */
async function connectDB() {
  if (mongoose.connection.readyState === 1 && prepared) return true;
  if (!env.mongoUri) return false;
  if (!pending) {
    if (Date.now() - lastFailure < RETRY_AFTER_MS) return false;
    pending = mongoose
      .connect(env.mongoUri, { dbName: env.dbName, serverSelectionTimeoutMS: 4000, maxPoolSize: 10 })
      .then(prepare)
      .then(() => true)
      .catch((error) => {
        lastFailure = Date.now();
        problem = `${env.mongoName}: ${reason(error)}`;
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

module.exports = { connectDB, isConnected, dbProblem: () => (isConnected() ? undefined : problem) };
