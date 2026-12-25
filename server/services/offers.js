const Offer = require('../models/Offer');
const AppError = require('../utils/AppError');
const Booking = require('../models/Booking');
const Order = require('../models/Order');

const live = () => ({ active: true, $or: [{ endsAt: null }, { endsAt: { $gt: new Date() } }] });
const liveOffers = () => Offer.find(live()).select('code text serviceType percent maxOff minSpend endsAt').sort({ createdAt: -1 }).limit(40).lean();

/** What a code takes off these lines, or why it does not work. */
const applyOffer = async (code, lines, user, phone) => {
  if (!code) return { discount: 0 };
  const offer = await Offer.findOne({ code: code.toUpperCase(), ...live() }).lean();
  if (!offer) return { discount: 0, problem: 'That code is not valid.' };
  const spend = lines.filter((line) => !offer.serviceType || line.serviceType === offer.serviceType).reduce((sum, line) => sum + line.price * line.qty, 0);
  if (!spend || spend < offer.minSpend) return { discount: 0, problem: `${offer.code} gives ${offer.text}. Your cart does not reach that yet.` };
  if (await Order.exists({ offer: offer.code, $or: [{ user }, ...(phone ? [{ phone }] : [])] })) return { discount: 0, problem: `You have already used ${offer.code}.` };
  return { discount: Math.min(Math.round((spend * offer.percent) / 100), offer.maxOff), offer: offer.code };
};

/** The same for a booking, where a code that does not work stops it. The town pays for the offer, so the captain or host loses nothing. */
const bookingOffer = async (code, serviceType, price, user, words = serviceType) => {
  if (!code) return { discount: 0 };
  const offer = await Offer.findOne({ code: code.toUpperCase(), serviceType, ...live() }).lean();
  if (!offer) throw new AppError(409, `That code does not work for ${words}.`);
  if (price < offer.minSpend) throw new AppError(409, `${offer.code} gives ${offer.text}. This comes to less.`);
  if (await Booking.exists({ user, offer: offer.code })) throw new AppError(409, `You have already used ${offer.code}.`);
  return { discount: Math.min(Math.round((price * offer.percent) / 100), offer.maxOff), offer: offer.code };
};

module.exports = { bookingOffer, liveOffers, applyOffer };
