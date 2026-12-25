const Booking = require('../models/Booking');
const Order = require('../models/Order');
const { CAPTAIN_SHARE } = require('./pricing');

const zero = (field) => ({ $ifNull: [field, 0] });

/**
 * What the town keeps from everything delivered or finished: its own goods less what they cost, delivery and gift fees and
 * its fifth of every ride and visit, less partners' pay and the offers and points it gave away. Tax and tips are not its money.
 */
async function profit(at = { $exists: true }) {
  const [[fees], [goods], [jobs]] = await Promise.all([
    Order.aggregate([{ $match: { status: 'Delivered', deliveredAt: at } }, { $group: { _id: null, kept: { $sum: { $subtract: [
      { $add: ['$shippingPrice', zero('$giftPrice'), { $cond: [{ $ifNull: ['$courierPay', false] }, zero('$tipPrice'), 0] }] },
      { $add: [zero('$courierPay'), zero('$discount'), zero('$pointsUsed')] },
    ] } } } }]),
    Order.aggregate([
      { $match: { status: 'Delivered', deliveredAt: at } },
      { $unwind: '$orderItems' },
      { $match: { 'orderItems.seller': null, 'orderItems.gone': null } },
      { $lookup: { from: 'products', localField: 'orderItems.product', foreignField: '_id', pipeline: [{ $project: { cost: 1 } }], as: 'item' } },
      { $set: { cost: { $first: '$item.cost' } } },
      { $group: { _id: null, sold: { $sum: { $multiply: ['$orderItems.qty', '$orderItems.price'] } }, cost: { $sum: { $multiply: ['$orderItems.qty', zero('$cost')] } }, unknown: { $sum: { $cond: [{ $gt: ['$cost', null] }, 0, '$orderItems.qty'] } } } },
    ]),
    Booking.aggregate([
      { $match: { $or: [{ status: 'Completed', completedAt: at }, { bookingType: 'Stay', status: 'Confirmed', 'dates.checkOut': { ...(at.$exists ? {} : at), $lt: new Date() } }] } },
      { $lookup: { from: 'products', localField: 'service', foreignField: '_id', pipeline: [{ $project: { seller: 1 } }], as: 'place' } },
      { $set: { full: { $add: ['$totalPrice', zero('$discount')] } } },
      { $group: { _id: null, kept: { $sum: { $subtract: [
        { $cond: [{ $eq: ['$bookingType', 'Stay'] }, { $cond: [{ $first: '$place.seller' }, 0, { $subtract: ['$full', zero('$taxPrice')] }] }, { $multiply: [{ $subtract: ['$full', zero('$extrasPrice')] }, 1 - CAPTAIN_SHARE] }] },
        { $add: [zero('$discount'), zero('$helperPay')] },
      ] } } } },
    ]),
  ]);
  return { profit: Math.round((fees?.kept || 0) + (goods?.sold || 0) - (goods?.cost || 0) + (jobs?.kept || 0)), withoutCost: goods?.unknown || 0 };
}

module.exports = { profit };
