const Booking = require('../models/Booking');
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
  await Product.updateOne({ _id: product }, { $set: { rating: Math.round((stats?.average || 0) * 10) / 10, numReviews: stats?.count || 0 } });
};

module.exports = { hasHad, updateRating };
