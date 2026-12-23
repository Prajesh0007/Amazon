const Notice = require('../models/Notice');
const Product = require('../models/Product');
const StockAlert = require('../models/StockAlert');

/** Puts a line under someone's bell. The thing it reports has already happened, so a failure here never undoes it. */
const notify = (user, text, link) => Notice.create({ user, text, link }).catch((error) => console.error('[notice]', error.message));

/** Tells everyone who asked, once, that an item is back. */
const tellWaiting = async (id) => {
  const alerts = await StockAlert.find({ product: id }).lean();
  const product = alerts.length && (await Product.findOne({ _id: id, isActive: true, stock: { $gt: 0 } }).select('name').lean());
  if (!product) return;
  // Whoever removes the alert sends the news, so two restocks at once tell each person once.
  await Promise.all(alerts.map(async ({ _id, user }) => (await StockAlert.deleteOne({ _id })).deletedCount && notify(user, `${product.name} is back in stock.`, `/product/${id}`)));
};

module.exports = { notify, tellWaiting };
