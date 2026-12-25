const Booking = require('../models/Booking');
const Business = require('../models/Business');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Review = require('../models/Review');

/** Whether someone has received this item, stayed there, or had the job done. Only they can rate it. */
const hasHad = async (user, product) =>
  Boolean(
    (await Order.exists({ user, status: 'Delivered', orderItems: { $elemMatch: { product, gone: null } } })) ||
      (await Booking.exists({ user, service: product, $or: [{ status: 'Completed' }, { bookingType: 'Stay', status: 'Confirmed', 'dates.checkOut': { $lt: new Date() } }] })),
  );

/** Works the average out again after a review is added or taken away. */
const updateRating = async (product) => {
  const [stats] = await Review.aggregate([{ $match: { product } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  const item = await Product.findOneAndUpdate({ _id: product }, { $set: { rating: Math.round((stats?.average || 0) * 10) / 10, numReviews: stats?.count || 0 } }).select('business').lean();
  if (!item?.business) return;
  // A restaurant is as good as its dishes, each counted as often as it was reviewed.
  const [all] = await Product.aggregate([{ $match: { business: item.business, numReviews: { $gt: 0 } } }, { $group: { _id: null, sum: { $sum: { $multiply: ['$rating', '$numReviews'] } }, count: { $sum: '$numReviews' } } }]);
  await Business.updateOne({ _id: item.business }, { $set: { rating: all ? Math.round((all.sum / all.count) * 10) / 10 : 0, numReviews: all?.count || 0 } });
};

module.exports = { hasHad, updateRating };
