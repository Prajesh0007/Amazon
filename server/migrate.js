/**
 * Moves records written before the database was split up into their new places. Runs once, by itself, when the site
 * connects. Every step only adds what is missing and removes the old copy last, so it is safe to run twice or be cut off.
 */
const mongoose = require('mongoose');
const Captain = require('./models/Captain');
const SavedItem = require('./models/SavedItem');
const ShoppingList = require('./models/ShoppingList');
const StockAlert = require('./models/StockAlert');
const PointsEntry = require('./models/PointsEntry');
const Product = require('./models/Product');
const Booking = require('./models/Booking');
const StayNight = require('./models/StayNight');
const Photo = require('./models/Photo');
const Order = require('./models/Order');
const User = require('./models/User');
const Prescription = require('./models/Prescription');
const { BUSINESSES, PRODUCTS } = require('./data/catalog');

const stamp = () => ({ createdAt: new Date(), updatedAt: new Date() });
const addOnce = (filter, fields) => ({ updateOne: { filter, update: { $setOnInsert: { ...fields, ...stamp() } }, upsert: true, timestamps: false } });
const save = (Model, steps) => (steps.length ? Model.bulkWrite(steps, { ordered: false }) : null);

async function moveUser(users, user) {
  const { _id } = user;
  if (user.role === 'captain' || user.numRatings > 0) await save(Captain, [addOnce({ user: _id }, { onDuty: Boolean(user.onDuty), rating: user.rating || 0, numRatings: user.numRatings || 0 })]);
  await save(SavedItem, (user.wishlist || []).filter((item) => item.product).map(({ product, list = 'General', price }) => addOnce({ user: _id, product }, { list, price })));
  await save(ShoppingList, (user.lists || []).map((list) => addOnce({ _id: list._id }, { user: _id, name: list.name, items: list.items || [] })));
  if (user.points > 0 && !(await PointsEntry.exists({ user: _id }))) await PointsEntry.create({ user: _id, amount: user.points, reason: 'opening' });
  if (user.address?.address) {
    const usual = { _id: new mongoose.Types.ObjectId(), label: 'Usual', ...user.address, isDefault: true };
    await users.updateOne({ _id, 'addresses.isDefault': { $ne: true } }, { $push: { addresses: { $each: [usual], $position: 0 } } });
  }
  await users.updateOne({ _id }, { $unset: { address: 1, wishlist: 1, lists: 1, onDuty: 1, rating: 1, numRatings: 1 } });
}

async function migrate() {
  // The unique indexes come first: they are what makes a second run add nothing. This also drops the one on the old seller field.
  await Promise.all([Captain, SavedItem, ShoppingList, StockAlert, PointsEntry, Product, Booking, StayNight, Photo, Prescription, Order].map((Model) => Model.syncIndexes()));
  const [users, products, reviews] = ['users', 'products', 'reviews'].map((name) => mongoose.connection.collection(name));
  let moved = 0;
  for await (const user of users.find({ $or: ['address', 'wishlist', 'lists', 'onDuty', 'rating', 'numRatings'].map((field) => ({ [field]: { $exists: true } })) })) {
    await moveUser(users, user);
    moved += 1;
  }
  for await (const { _id, waiting } of products.find({ waiting: { $exists: true } }, { projection: { waiting: 1 } })) {
    await save(StockAlert, (waiting || []).map((user) => addOnce({ product: _id, user }, {})));
    await products.updateOne({ _id }, { $unset: { waiting: 1 } });
  }
  // "seller" was a name and an id. Now it is only the id, and items the town sells itself have none.
  await products.updateMany({ 'seller.id': { $type: 'objectId' } }, [{ $set: { seller: '$seller.id' } }]);
  await products.updateMany({ seller: { $type: 'object' } }, { $unset: { seller: 1 } });
  await products.updateMany({ manufacturer: { $exists: true } }, { $unset: { manufacturer: 1 } });
  await reviews.updateMany({ name: { $exists: true } }, { $unset: { name: 1 } });
  // Medicines from sellers skipped the prescription rule. Only the town's own pharmacy sells them now.
  await products.updateMany({ serviceType: 'Pharmacy', seller: { $type: 'objectId' } }, { $set: { isActive: false } });
  const planned = mongoose.connection.collection('bookings');
  for await (const { _id, scheduledFor } of planned.find({ scheduledFor: { $type: 'date' }, hours: { $exists: false } }, { projection: { scheduledFor: 1 } })) {
    // Two jobs a captain already holds for the same hour both stay. Only new clashes are refused.
    await planned.updateOne({ _id }, { $set: { hours: Booking.hoursOf(scheduledFor) } }).catch((error) => { if (error.code !== 11000) throw error; });
  }
  await mongoose.connection.collection('staynights').updateMany({ endsAt: { $exists: false } }, [{ $set: { endsAt: { $dateFromString: { dateString: '$night' } } } }]);
  // Approvals that only named a medicine now allow one pack of it.
  const papers = mongoose.connection.collection('prescriptions');
  for await (const { _id, medicines } of papers.find({ 'medicines.0': { $type: 'objectId' } }, { projection: { medicines: 1 } })) {
    await papers.updateOne({ _id }, { $set: { medicines: medicines.map((product) => ({ product, packs: 1, left: 1 })) } });
  }
  // The two kitchens that were always open get their hours, unless someone has already set them.
  await Promise.all(BUSINESSES.filter((b) => b.hours).map((b) => mongoose.connection.collection('businesses').updateOne({ _id: new mongoose.Types.ObjectId(b._id), hours: { $exists: false } }, { $set: { hours: b.hours } })));
  await Promise.all([Photo, Prescription].map((Model) => Model.collection.updateMany({ bytes: { $exists: false } }, [{ $set: { bytes: { $binarySize: '$image' } } }])));
  await Captain.updateMany({ skills: { $exists: false } }, { $set: { skills: ['Ride'] } });
  await Photo.updateMany({ shop: { $exists: false }, owner: { $in: await User.find({ role: { $in: ['seller', 'admin'] } }).distinct('_id') } }, { $set: { shop: true } });
  await Photo.updateMany({ shop: { $exists: false } }, { $set: { shop: false } });
  await planned.updateMany({ bookingType: 'Stay', taxPrice: { $exists: false } }, [{ $set: { taxPrice: { $round: [{ $subtract: ['$totalPrice', { $divide: ['$totalPrice', 1.18] }] }, 0] } } }]); // The rate they were booked at.
  for await (const { _id, service } of planned.find({ bookingType: 'HomeService', skill: { $exists: false } }, { projection: { service: 1 } })) {
    const kind = (await products.findOne({ _id: service }, { projection: { category: 1 } }))?.category;
    if (kind) await planned.updateOne({ _id }, { $set: { skill: kind } });
  }
  // Everything still on its way gets a PIN, which its customer now sees.
  const pin = [{ $set: { pin: { $substrBytes: [{ $toString: { $toInt: { $add: [10_000, { $multiply: [{ $rand: {} }, 9_999] }] } } }, 1, 4] } } }];
  await Order.collection.updateMany({ pin: { $exists: false }, status: { $in: ['Placed', 'Packed', 'Out for delivery'] } }, pin);
  await planned.updateMany({ pin: { $exists: false }, bookingType: { $in: ['Ride', 'HomeService'] }, status: { $in: ['Pending', 'Confirmed', 'Arriving'] } }, pin);
  // Fruit and vegetables now come in weights. What people saved before meant a whole kilo.
  for (const { _id, choices } of PRODUCTS.filter((item) => item.serviceType === 'Grocery' && item.choices)) {
    const product = new mongoose.Types.ObjectId(_id);
    await Promise.all(['carts', 'shoppinglists', 'repeatorders'].map((name) => mongoose.connection.collection(name).updateMany({ 'items.product': product }, { $set: { 'items.$[line].choice': choices[0].values[0] } }, { arrayFilters: [{ 'line.product': product, 'line.choice': { $in: ['', null] } }] })));
  }
  return { people: moved };
}

module.exports = migrate;
