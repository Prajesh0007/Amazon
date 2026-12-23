/**
 * Loads the sample catalogue: `npm run seed`
 *
 * Safe to run again. It adds or updates the sample items and leaves accounts, orders,
 * bookings and sellers' own listings alone. `npm run seed -- --prune` also hides items
 * in the database that belong to no seller and are not in the sample catalogue.
 */
const mongoose = require('mongoose');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const Product = require('./models/Product');
const Business = require('./models/Business');
const Offer = require('./models/Offer');
const { PRODUCTS, BUSINESSES, OFFERS } = require('./data/catalog');

const upsertAll = (Model, docs) =>
  Model.bulkWrite(
    docs.map(({ _id, rating, numReviews, stock, hours, ...fields }) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(_id) },
        // Ratings, stock and opening hours change through real use, so they are only set the first time.
        update: { $set: fields, $setOnInsert: { ...(rating !== undefined && { rating, numReviews }), ...(stock !== undefined && { stock }), ...(hours && { hours }) } },
        upsert: true,
      },
    })),
  );

async function seed({ prune = false } = {}) {
  // Also drops indexes that an earlier version made and this one has replaced.
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
  const businesses = await upsertAll(Business, BUSINESSES);
  const products = await upsertAll(Product, PRODUCTS);
  await upsertAll(Offer, OFFERS);
  let hidden = 0;
  if (prune) {
    const result = await Product.updateMany({ _id: { $nin: PRODUCTS.map((p) => p._id) }, seller: null, isActive: { $ne: false } }, { $set: { isActive: false } });
    hidden = result.modifiedCount;
  }
  return { businesses: businesses.upsertedCount, productsAdded: products.upsertedCount, productsUpdated: products.modifiedCount, hidden };
}

if (require.main === module) {
  (async () => {
    if (!env.mongoUri) throw new Error('Set MONGO_URI in server/.env first.');
    if (!(await connectDB())) throw new Error('Could not reach the database. Check MONGO_URI and the network access list.');
    console.log('Catalogue loaded:', await seed({ prune: process.argv.includes('--prune') }));
  })()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = seed;
