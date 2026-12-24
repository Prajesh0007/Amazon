const RepeatOrder = require('../models/RepeatOrder');
const User = require('../models/User');
const { notify } = require('./notices');

const IST = 5.5 * 3_600_000;
const dayFrom = (days, from = Date.now() + IST) => new Date(+new Date(from) + days * 86_400_000).toISOString().slice(0, 10);

/** Places every weekly order that is due. Safe to run twice: each week of each order has its own key. */
async function runRepeats() {
  const { placeOrder } = require('../routes/orders'); // Loaded here because that file also needs the services.
  const today = dayFrom(0);
  let placed = 0;
  // shortcut: one after another within one request, split it into a queue when hundreds fall on the same day.
  for (const repeat of await RepeatOrder.find({ nextOn: { $lte: today } }).lean()) {
    const person = await User.findOne({ _id: repeat.user, status: 'active' });
    if (person) {
      const items = repeat.items.map((line) => ({ ...line, product: String(line.product) }));
      try {
        const { order, isNew } = await placeOrder(person, { items, shippingAddress: repeat.shippingAddress, phone: repeat.phone || person.phone, paymentMethod: 'Cash on delivery', tip: 0, usePoints: false, idempotencyKey: `weekly:${repeat._id}:${repeat.nextOn}` }, { fromCart: false, upTo: repeat.price ? repeat.price * 1.2 : undefined }); // A fifth more than last time is worth asking about.
        repeat.price = order.itemsPrice;
        if (isNew) {
          placed += 1;
          await notify(person._id, `Your weekly groceries are ordered. Keep ₹${order.totalPrice.toLocaleString('en-IN')} ready.`, `/orders/${order._id}`);
        }
      } catch (error) {
        if (!error.status) throw error; // Not something the customer can fix, so it is tried again tomorrow.
        await notify(person._id, `Your weekly groceries were not ordered. ${error.message}`, '/orders');
      }
    }
    let next = repeat.nextOn;
    while (next <= today) next = dayFrom(7, next);
    await RepeatOrder.updateOne({ _id: repeat._id }, { $set: { nextOn: next, price: repeat.price } });
  }
  return placed;
}

module.exports = { runRepeats, dayFrom };
