const Notice = require('../models/Notice');
const Product = require('../models/Product');

/** Puts a line under someone's bell. The thing it reports has already happened, so a failure here never undoes it. */
const notify = (user, text, link) => Notice.create({ user, text, link }).catch((error) => console.error('[notice]', error.message));

/** Tells everyone who asked, once, that an item is back. */
const tellWaiting = async (id) => {
  const product = await Product.findOneAndUpdate({ _id: id, isActive: true, stock: { $gt: 0 }, 'waiting.0': { $exists: true } }, { $unset: { waiting: 1 } }, { returnDocument: 'before' }).select('name +waiting').lean();
  await Promise.all((product?.waiting || []).map((user) => notify(user, `${product.name} is back in stock.`, `/product/${id}`)));
};

module.exports = { notify, tellWaiting };
