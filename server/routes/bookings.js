const express = require('express');
const Booking = require('../models/Booking');
const Product = require('../models/Product');
const StayNight = require('../models/StayNight');
const AppError = require('../utils/AppError');
const catalogue = require('../services/catalogue');
const { roadDistanceKm, priced, rideFare, rentFare, RENT_KM, nightsBetween, nightList, stayTax } = require('../services/pricing');
const { validate, z, spot, objectId, text, idParam } = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { requireDb, writeLimiter, placeLimiter } = require('../middleware/security');
const places = require('../services/places');
const crypto = require('crypto');
const Captain = require('../models/Captain');
const User = require('../models/User');
const Photo = require('../models/Photo');
const { notify } = require('../services/notices');
const { bookingOffer } = require('../services/offers');

const atomically = require('../utils/atomically');
const inTurn = require('../utils/inTurn');
const PARTS = require('../data/parts');
const StayMessage = require('../models/StayMessage');

const router = express.Router();

const NEAR_KM = 5;
const IST_OFFSET_MS = 5.5 * 3_600_000;
const todayInIndia = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);

const place = z.object({ address: text(2, 160, 'The place'), lat: z.number().min(6).max(38), lng: z.number().min(68).max(98) });
const day = z.iso.date('Choose a date.');

const rideTrip = z.object({ pickup: place, drop: place.optional(), stops: z.array(place).max(3, 'Add up to three stops.').default([]), rentHours: z.number().int().min(1).max(8, 'You can keep a vehicle for up to 8 hours.').optional() });
const rideDistance = ({ pickup, drop, stops, rentHours }) => {
  if (rentHours) return rentHours * RENT_KM;
  if (!drop) throw new AppError(400, 'Choose where you are going.');
  const way = [pickup, ...stops, drop];
  const legs = way.slice(1).map((next, i) => roadDistanceKm(way[i], next));
  if (legs.some((leg) => leg < 0.3)) throw new AppError(400, 'Two of those places are almost next to each other. Choose places further apart.');
  const km = Math.round(legs.reduce((sum, leg) => sum + leg, 0) * 10) / 10;
  if (km > 80) throw new AppError(400, 'Rides cover up to 80 km. Choose a closer drop-off.');
  return km;
};

const stayDates = ({ checkIn, checkOut }) => {
  if (checkIn < todayInIndia()) throw new AppError(400, 'Check-in cannot be in the past.');
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  const nights = nightsBetween(start, end);
  if (nights < 1) throw new AppError(400, 'Check-out has to be after check-in.');
  if (nights > 30) throw new AppError(400, 'You can book up to 30 nights at a time.');
  if (nightsBetween(new Date(), start) > 365) throw new AppError(400, 'You can book up to a year ahead.');
  return { start, end, nights };
};

const fareOf = (product, km, hours) => (hours ? rentFare(product, hours) : rideFare(product, km));

/** Any address, not only the well-known places. When the map service is down, the list and the map still work. */
const near = { lat: z.coerce.number().min(6).max(38).default(19.05), lng: z.coerce.number().min(68).max(98).default(72.86) };
const offline = () => { throw new AppError(503, 'Address search is not answering. Choose a place from the list or press the map.'); };
router.get('/places', placeLimiter, validate({ query: z.object({ q: text(3, 100, 'The place'), ...near }) }), async (req, res) => res.json(await places.search(req.valid.query.q, req.valid.query).catch(offline)));
router.get('/place-name', placeLimiter, validate({ query: z.object(near) }), async (req, res) => res.json({ address: null, ...(await places.nameAt(req.valid.query).catch(() => null)) }));

/** Fares for every vehicle. Open to everyone, so people can see a price before signing in. */
router.post('/ride-quote', validate({ body: rideTrip }), async (req, res) => {
  const distanceKm = rideDistance(req.valid.body);
  const { products, demo } = await catalogue.listProducts({ serviceType: 'Ride', sort: 'price-low', limit: 12 });
  res.json({ distanceKm, demo, options: products.map((p) => ({ ...p, fare: fareOf(p, distanceKm, req.valid.body.rentHours) })) });
});

/** What family sees of a shared trip: enough to follow it, nothing about how to reach anyone. */
router.get('/trip/:code', requireDb, validate({ params: z.object({ code: z.string().regex(/^[0-9a-f]{32}$/) }) }), async (req, res) => {
  const ride = await Booking.findOne({ shareCode: req.valid.params.code, status: { $in: ['Confirmed', 'Arriving', 'In-Progress'] } }).populate('user captain', 'name').lean();
  if (!ride) throw new AppError(404, 'This trip is over, or the link is not complete.');
  const first = (person) => person?.name.split(' ')[0];
  res.json({ passenger: first(ride.user), captain: first(ride.captain), vehicle: ride.serviceName, status: ride.status, pickup: ride.pickupLocation, drop: ride.dropLocation, stops: ride.stops, rentHours: ride.rentHours, captainAt: ride.captainAt });
});

/** The nights a stay has no room left, for its calendar. */
router.get('/stay-nights/:id', requireDb, validate({ params: idParam }), async (req, res) => {
  const stay = await findService(req.valid.params.id, 'Stay');
  const full = await StayNight.distinct('night', { product: stay._id, night: { $gte: todayInIndia() }, booked: { $gte: stay.stock } });
  res.json([...new Set([...full, ...(stay.blocked || [])])]);
});

/** Captains waiting close by, for the map. Only roughly where they are, and never who. */
router.get('/captains', requireDb, validate({ query: z.object({ lat: z.coerce.number().min(6).max(38), lng: z.coerce.number().min(68).max(98) }) }), async (req, res) => {
  const { lat, lng } = req.valid.query;
  const near = await Captain.find({ onDuty: true, skills: 'Ride', 'place.at': { $gt: new Date(Date.now() - 15 * 60_000) }, 'place.lat': { $gt: lat - NEAR_KM / 111, $lt: lat + NEAR_KM / 111 }, 'place.lng': { $gt: lng - NEAR_KM / 100, $lt: lng + NEAR_KM / 100 } }).select('place').limit(12).lean();
  res.json(near.map(({ place }) => ({ lat: Math.round(place.lat * 500) / 500, lng: Math.round(place.lng * 500) / 500 })));
});

/** What parts cost, for everyone to see before booking. */
router.get('/parts', validate({ query: z.object({ skill: z.string().trim().max(60) }) }), (req, res) => res.json((PARTS[req.valid.query.skill] || []).map(([name, price]) => ({ name, price }))));

router.use(requireDb, protect);

const when = z.iso.datetime({ error: 'Choose a date and time.' });
/** The captain of an earlier, finished booking of this person's, to be asked first. */
const sameCaptain = async (id, user) => (id ? (await Booking.findOne({ _id: id, user, status: 'Completed' }).select('captain').lean())?.captain : undefined);
/** Between half an hour from now and so many days ahead. */
const bookedTime = (value, days) => {
  const time = new Date(value);
  if (time - Date.now() < 30 * 60_000) throw new AppError(400, 'Choose a time at least 30 minutes from now.');
  if (time - Date.now() > days * 86_400_000) throw new AppError(400, `You can book up to ${days} days ahead.`);
  return time;
};
const visitTime = (value) => {
  const time = bookedTime(value, 30);
  const hour = new Date(time.getTime() + IST_OFFSET_MS).getUTCHours();
  if (hour < 8 || hour >= 20) throw new AppError(400, 'Visits run from 8 am to 8 pm. Choose a time in between.');
  return time;
};

/** People who do home visits, best rated first. Only a first name is shown. */
router.get('/workers', validate({ query: z.object({ skill: z.string().trim().min(2).max(60) }) }), async (req, res) => {
  const desks = await Captain.find({ skills: req.valid.query.skill }).sort({ rating: -1, numRatings: -1 }).limit(60).populate({ path: 'user', match: { role: 'captain', status: 'active' }, select: 'name' }).lean();
  res.json(desks.filter(({ user }) => user && String(user._id) !== String(req.user._id)).slice(0, 12).map(({ user, rating, numRatings }) => ({ _id: user._id, name: user.name.split(' ')[0], rating, numRatings })));
});
const chosenWorker = async (id, skill) => {
  if (id && !((await User.exists({ _id: id, role: 'captain', status: 'active' })) && (await Captain.exists({ user: id, skills: skill })))) throw new AppError(400, 'That person no longer takes jobs. Choose someone else.');
  return id;
};

const HEAD_START_MS = 60_000;
/** Captains on duty close to the pickup, from a place they shared in the last 15 minutes. */
const captainsNear = async (pickup, me) => {
  const box = { lat: NEAR_KM / 111, lng: NEAR_KM / 100 };
  const waiting = await Captain.find({ onDuty: true, user: { $ne: me }, 'place.at': { $gt: new Date(Date.now() - 15 * 60_000) }, 'place.lat': { $gt: pickup.lat - box.lat, $lt: pickup.lat + box.lat }, 'place.lng': { $gt: pickup.lng - box.lng, $lt: pickup.lng + box.lng } }).select('user').limit(50).lean();
  return waiting.map(({ user }) => user);
};

const freeNights = (product, nights, session) => StayNight.updateMany({ product, night: { $in: nights }, booked: { $gt: 0 } }, { $inc: { booked: -1 } }, { session });

/** Takes one room for each night, or none at all. Run it in the turn of this place, so nobody else is counting. */
const takeNights = async (place, nights, session) => {
  const { stock, blocked, name } = (await Product.findOne({ _id: place, isActive: true }).session(session).lean()) || {};
  if (!stock) throw new AppError(409, 'This place is no longer taking guests.');
  const kept = nights.find((night) => blocked?.includes(night));
  if (kept) throw new AppError(409, `The host is not taking guests on ${kept}. Try other dates.`);
  const full = await StayNight.findOne({ product: place, night: { $in: nights }, booked: { $gte: stock } }).sort({ night: 1 }).session(session).lean();
  if (full) throw new AppError(409, `${name} is full on ${full.night}. Try other dates.`);
  await StayNight.bulkWrite(nights.map((night) => ({ updateOne: { filter: { product: place, night }, update: { $inc: { booked: 1 }, $setOnInsert: { endsAt: new Date(`${night}T00:00:00Z`) } }, upsert: true } })), { session });
};

const findService = async (id, serviceType) => {
  const product = await Product.findOne({ _id: id, serviceType, isActive: true }).lean();
  if (!product) throw new AppError(404, 'That service is no longer available.');
  return priced(product);
};

/** Nothing is paid in advance, so a person can only hold a few at a time. */
const MAX_HELD = 3;
const checkHeld = async (user, bookingType, more, words, session) => {
  if ((await Booking.countDocuments({ user, bookingType, status: { $in: ['Pending', 'Confirmed'] }, ...more }).session(session)) >= MAX_HELD) throw new AppError(409, `You already have ${MAX_HELD} ${words} booked. Finish or cancel one first.`);
};
/** What every booking form sends along: its own key, and the total it showed. */
const asked = { requestKey: z.uuid().optional(), expectedTotal: z.number().min(0).optional(), code: z.string().trim().max(20).optional() };
const usedCode = (error) => (error.code === 11000 && error.message.includes('one_use_of_a_code') ? new AppError(409, 'You have already used that code.') : error);
const samePrice = (expected, total) => {
  if (expected !== undefined && Math.abs(expected - total) >= 1) throw new AppError(409, `The price changed while you were here. It is now ₹${total.toLocaleString('en-IN')}. Refresh the page to see it, then book again.`);
};
/** Books in this person's turn. A request that is sent again, because the connection dropped, gets the booking it already made. */
const bookOnce = async (req, also, make) => {
  const { requestKey } = req.valid.body;
  let booking;
  let isNew;
  await inTurn([`user:${req.user._id}`, ...also], async (session) => {
    const made = requestKey && (await Booking.findOne({ user: req.user._id, requestKey, status: { $ne: 'Cancelled' } }).session(session));
    isNew = !made;
    booking = made || (await Booking.create([{ ...(await make(session)), requestKey }], { session }))[0];
  });
  return { booking, isNew };
};
const newPin = () => String(crypto.randomInt(10_000)).padStart(4, '0');

const baseBooking = (req, product, status) => ({
  user: req.user._id,
  service: product._id,
  serviceName: product.name,
  image: product.images?.[0],
  status,
  statusHistory: [{ status }],
});

router.post('/ride', writeLimiter, validate({ body: rideTrip.extend({ service: objectId, scheduledFor: when.optional(), again: objectId.optional(), ...asked }) }), async (req, res) => {
  const { service, pickup, stops, rentHours } = req.valid.body;
  const drop = rentHours ? pickup : req.valid.body.drop; // A rental ends where it began, unless they agree on something else.
  const scheduledFor = req.valid.body.scheduledFor && bookedTime(req.valid.body.scheduledFor, 7);
  const later = Boolean(scheduledFor);
  const product = await findService(service, 'Ride');
  const distanceKm = rideDistance(req.valid.body);
  const fare = fareOf(product, distanceKm, rentHours);
  const { discount, offer } = await bookingOffer(req.valid.body.code, 'Ride', fare, req.user._id, 'rides');
  const totalPrice = fare - discount;
  samePrice(req.valid.body.expectedTotal, totalPrice);
  const near = later ? [] : await captainsNear(pickup, req.user._id);
  const prefer = await sameCaptain(req.valid.body.again, req.user._id);
  const { booking } = await bookOnce(req, [], async (session) => {
    if (later) await checkHeld(req.user._id, 'Ride', { later: true, scheduledFor: { $gt: new Date() } }, 'rides', session);
    return { ...baseBooking(req, product, 'Pending'), ...(near.length && { near, nearUntil: new Date(Date.now() + HEAD_START_MS) }), offer, discount, bookingType: 'Ride', later, scheduledFor, hours: later ? Booking.hoursOf(scheduledFor, Math.max(2, rentHours || 0)) : undefined, stops: stops.length && !rentHours ? stops : undefined, rentHours, pin: newPin(), prefer, pickupLocation: pickup, dropLocation: drop, distanceKm, totalPrice };
  }).catch((error) => {
    // One ride at a time: the unique index lets no second one through.
    if (error.code === 11000 && !error.message.includes('one_use_of_a_code')) throw new AppError(409, 'You already have a ride in progress. Finish or cancel it first.');
    throw usedCode(error);
  });
  res.status(201).json(present(booking));
});

router.post('/stay', writeLimiter, validate({ body: z.object({ service: objectId, checkIn: day, checkOut: day, guests: z.coerce.number().int().min(1).max(30), ...asked }) }), async (req, res) => {
  const { service, guests } = req.valid.body;
  const product = await findService(service, 'Stay');
  const { start, end, nights } = stayDates(req.valid.body);
  if (product.maxGuests && guests > product.maxGuests) throw new AppError(400, `This stay sleeps up to ${product.maxGuests}.`);
  if (String(product.seller) === String(req.user._id)) throw new AppError(409, 'You cannot book your own place.');
  const list = nightList(start, nights);
  const taxPrice = stayTax(product, nights);
  const { discount, offer } = await bookingOffer(req.valid.body.code, 'Stay', Math.round(product.price * nights), req.user._id, 'stays');
  const totalPrice = Math.round(product.price * nights) + taxPrice - discount;
  samePrice(req.valid.body.expectedTotal, totalPrice);
  const { booking, isNew } = await bookOnce(req, [`stay:${product._id}`], async (session) => {
    await checkHeld(req.user._id, 'Stay', { 'dates.checkOut': { $gt: new Date() } }, 'stays', session);
    await takeNights(product._id, list, session);
    return { ...baseBooking(req, product, 'Confirmed'), pin: newPin(), bookingType: 'Stay', dates: { checkIn: start, checkOut: end }, cancelBy: new Date(+start - (product.cancelDays || 0) * 86_400_000), nights, guests, taxPrice, offer, discount, totalPrice };
  }).catch((error) => { throw usedCode(error); });
  if (isNew && product.seller) await notify(product.seller, `${req.user.name} booked ${product.name} from ${req.valid.body.checkIn}.`, '/business/desk');
  res.status(201).json(booking);
});

router.post('/home-service', writeLimiter, validate({ body: z.object({ service: objectId, scheduledFor: when, address: text(8, 240, 'The address'), at: spot.optional(), problem: z.string().trim().max(300).optional(), again: objectId.optional(), worker: objectId.optional(), photos: z.array(z.string().regex(/^\/api\/photos\/[0-9a-f]{24}$/)).max(3, 'Add up to three photos.').default([]), ...asked }) }), async (req, res) => {
  const { service, address, at, problem } = req.valid.body;
  const product = await findService(service, 'HomeService');
  const scheduledFor = visitTime(req.valid.body.scheduledFor);
  const { discount, offer } = await bookingOffer(req.valid.body.code, 'HomeService', product.price, req.user._id, 'home help');
  const totalPrice = product.price - discount;
  samePrice(req.valid.body.expectedTotal, totalPrice);
  const { photos } = req.valid.body;
  if (photos.length && (await Photo.countDocuments({ _id: { $in: photos.map((url) => url.slice(-24)) }, owner: req.user._id })) !== new Set(photos).size) throw new AppError(400, 'Add your own photos.');
  const prefer = (await sameCaptain(req.valid.body.again, req.user._id)) || (await chosenWorker(req.valid.body.worker, product.category));
  const { booking } = await bookOnce(req, [], async (session) => {
    await checkHeld(req.user._id, 'HomeService', { scheduledFor: { $gt: new Date() } }, 'visits', session);
    return { ...baseBooking(req, product, 'Pending'), pin: newPin(), skill: product.category, guaranteeDays: product.guaranteeDays, photos: photos.length ? photos : undefined, bookingType: 'HomeService', scheduledFor, hours: Booking.hoursOf(scheduledFor), address, at, problem, prefer, offer, discount, totalPrice };
  }).catch((error) => { throw usedCode(error); });
  res.status(201).json(booking);
});

/** The problem came back: the same person comes again for nothing, once, while the guarantee lasts. */
router.post('/:id/redo', writeLimiter, validate({ params: idParam, body: z.object({ scheduledFor: when, problem: text(5, 300, 'What went wrong') }) }), async (req, res) => {
  const first = await Booking.findOne({ _id: req.valid.params.id, user: req.user._id, bookingType: 'HomeService', status: 'Completed', guaranteeDays: { $gt: 0 }, redoOf: null }).lean();
  if (!first) throw new AppError(404, 'This visit has no guarantee.');
  if (+first.completedAt + first.guaranteeDays * 86_400_000 < Date.now()) throw new AppError(409, 'The guarantee on this visit has ended.');
  const scheduledFor = visitTime(req.valid.body.scheduledFor);
  // One that nobody came to does not use the guarantee up.
  await Booking.updateMany({ redoOf: first._id, status: 'Pending', scheduledFor: { $lt: new Date() } }, { $set: { status: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled' } } });
  const worker = await User.exists({ _id: first.captain, role: 'captain', status: 'active' });
  const { user, service, serviceName, image, address, at, skill } = first;
  const booking = await Booking.create({ user, service, serviceName, image, address, at, skill, bookingType: 'HomeService', status: 'Pending', statusHistory: [{ status: 'Pending' }], scheduledFor, hours: Booking.hoursOf(scheduledFor), pin: newPin(), problem: req.valid.body.problem, prefer: worker ? first.captain : undefined, redoOf: first._id, totalPrice: 0 }).catch((error) => {
    throw error.code === 11000 ? new AppError(409, 'You have already booked the free visit for this job.') : error;
  });
  if (worker) await notify(first.captain, `${serviceName}: the problem came back. Please go again, under the guarantee.`, '/partners/desk');
  res.status(201).json(present(booking));
});

/** What time alone has changed: a stay whose check-out has passed is finished, and a job nobody took in time was missed. */
const present = (booking) => {
  const { near, nearUntil, passedBy, pinMisses, ...result } = booking.toObject ? booking.toObject() : booking;
  if (result.bookingType === 'Stay' && result.status === 'Confirmed' && result.dates?.checkOut < new Date()) result.status = 'Completed';
  if (result.status === 'Pending' && result.scheduledFor < new Date()) result.status = 'Missed';
  if (result.captain?.name) {
    const { desk, ...captain } = result.captain;
    result.captain = { ...captain, rating: desk?.rating || 0, numRatings: desk?.numRatings || 0 };
  }
  return result;
};
const withCaptain = { path: 'captain', select: 'name phone', populate: { path: 'desk', select: 'user rating numRatings' } };

/** What a guest needs to arrive, once the place is theirs. */
const withArrival = async (bookings) => {
  const mine = (b) => b.bookingType === 'Stay' && b.status === 'Confirmed';
  const stays = await Product.find({ _id: { $in: bookings.filter(mine).map((b) => b.service) } }).select('+directions checkInHour rules seller').lean();
  return bookings.map((b) => {
    if (!mine(b)) return b;
    const { seller, ...arrival } = stays.find((stay) => String(stay._id) === String(b.service)) || {};
    return { ...b, arrival, hasHost: Boolean(seller) };
  });
};

router.get('/', async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).populate(withCaptain).lean();
  res.json(await withArrival(bookings.map(present)));
});

router.get('/:id', validate({ params: idParam }), async (req, res) => {
  const booking = await Booking.findOne({ _id: req.valid.params.id, user: req.user._id }).populate(withCaptain).lean();
  if (!booking) throw new AppError(404, 'We could not find that booking.');
  res.json(present(booking));
});

/** Finds a stay for its guest or its host, and says which one is asking. Everyone else gets the same answer as for no booking. */
const stayFor = async (id, user) => {
  const stay = await Booking.findOne({ _id: id, bookingType: 'Stay' }).select('user service serviceName status dates').lean();
  const host = stay && (await Product.findById(stay.service).select('seller').lean())?.seller;
  const from = stay && (String(stay.user) === String(user) ? 'guest' : String(host) === String(user) ? 'host' : null);
  if (!from) throw new AppError(404, 'We could not find that booking.');
  return { stay, host, from };
};

router.get('/:id/messages', validate({ params: idParam }), async (req, res) => {
  const { stay, from } = await stayFor(req.valid.params.id, req.user._id);
  res.json({ side: from, messages: await StayMessage.find({ booking: stay._id }).sort({ at: 1 }).limit(200).select('from text at').lean() });
});

router.post('/:id/messages', writeLimiter, validate({ params: idParam, body: z.object({ text: text(1, 1000, 'Your message') }) }), async (req, res) => {
  const { stay, host, from } = await stayFor(req.valid.params.id, req.user._id);
  if (!host) throw new AppError(409, 'The town runs this place. Write to the help desk instead.');
  if (stay.status !== 'Confirmed' || +stay.dates.checkOut + 7 * 86_400_000 < Date.now()) throw new AppError(409, 'This booking is over, so messages are closed.');
  if ((await StayMessage.countDocuments({ booking: stay._id })) >= 200) throw new AppError(409, 'This conversation is full. Write to the help desk instead.');
  const { _id, at } = await StayMessage.create({ booking: stay._id, user: req.user._id, from, text: req.valid.body.text });
  await notify(from === 'guest' ? host : stay.user, `${req.user.name.split(' ')[0]} wrote about ${stay.serviceName}.`, from === 'guest' ? '/business/desk' : '/orders?tab=bookings');
  res.status(201).json({ _id, from, text: req.valid.body.text, at });
});

router.post('/:id/cancel', validate({ params: idParam }), async (req, res) => {
  let booking;
  // The room is free again together with the cancellation, or neither happens.
  await atomically(async (session) => {
    booking = await Booking.findOneAndUpdate(
    {
      _id: req.valid.params.id,
      user: req.user._id,
      // Once a captain has set off, they get ten minutes to turn up.
      $and: [{ $or: [{ status: { $in: ['Pending', 'Confirmed'] } }, { status: 'Arriving', $expr: { $lt: [{ $last: '$statusHistory.at' }, new Date(Date.now() - 10 * 60_000)] } }] }],
      // A stay can be cancelled until the time its host set, or until it starts if it was booked before there was one.
      $or: [{ bookingType: { $ne: 'Stay' } }, { cancelBy: { $gt: new Date() } }, { cancelBy: null, 'dates.checkIn': { $gt: new Date() } }],
    },
    { $set: { status: 'Cancelled' }, $unset: { offer: 1 }, $push: { statusHistory: { status: 'Cancelled' } } },
    { returnDocument: 'after', session },
    );
    if (booking?.bookingType === 'Stay') await freeNights(booking.service, nightList(booking.dates.checkIn, booking.nights), session);
  });
  if (!booking) {
    const late = await Booking.exists({ _id: req.valid.params.id, user: req.user._id, bookingType: 'Stay', status: 'Confirmed', 'dates.checkIn': { $gt: new Date() } });
    if (late) throw new AppError(409, 'The time to cancel this stay has passed. Write to the help desk if something serious happened.');
    if (await Booking.exists({ _id: req.valid.params.id, user: req.user._id })) throw new AppError(409, 'Your captain is on the way or has started. If they do not turn up, you can cancel ten minutes after they set off.');
    throw new AppError(404, 'We could not find that booking.');
  }
  if (booking.captain) await notify(booking.captain, `${booking.serviceName}${booking.scheduledFor ? ` on ${booking.scheduledFor.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric' })}` : ''} was cancelled by the customer.`, '/partners/desk');
  if (booking.bookingType === 'Stay') {
    const host = (await Product.findById(booking.service).select('seller').lean())?.seller;
    if (host) await notify(host, `${req.user.name} cancelled ${booking.serviceName} from ${booking.dates.checkIn.toISOString().slice(0, 10)}.`, '/business/desk');
  }
  res.json(booking);
});

/** A new time. Whoever had taken the visit may not be free then, so it is offered again. */
router.patch('/:id/time', writeLimiter, validate({ params: idParam, body: z.object({ scheduledFor: when }) }), async (req, res) => {
  const scheduledFor = visitTime(req.valid.body.scheduledFor);
  const before = await Booking.findOneAndUpdate(
    { _id: req.valid.params.id, user: req.user._id, bookingType: 'HomeService', status: { $in: ['Pending', 'Confirmed'] } },
    { $set: { scheduledFor, hours: Booking.hoursOf(scheduledFor), status: 'Pending' }, $unset: { captain: 1 }, $push: { statusHistory: { status: 'Pending' } } },
    { returnDocument: 'before' },
  );
  if (!before) throw new AppError(409, 'This visit can no longer be moved.');
  if (before.captain) await notify(before.captain, `${before.serviceName} was moved to another time and is open again.`, '/partners/desk');
  res.json(await Booking.findById(before._id));
});

router.post('/:id/rating', validate({ params: idParam, body: z.object({ stars: z.number().int().min(1).max(5) }) }), async (req, res) => {
  const booking = await Booking.findOneAndUpdate({ _id: req.valid.params.id, user: req.user._id, status: 'Completed', captain: { $ne: null }, rating: null }, { $set: { rating: req.valid.body.stars } }, { returnDocument: 'after' });
  if (!booking) throw new AppError(409, 'You can rate a finished ride or visit once.');
  const [all] = await Booking.aggregate([{ $match: { captain: booking.captain, rating: { $ne: null } } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Captain.updateOne({ user: booking.captain }, { $set: { rating: Math.round(all.average * 10) / 10, numRatings: all.count } }, { upsert: true });
  res.json(booking);
});

/** The customer's answer to an extra cost. Saying yes adds it to the total, once. */
router.post('/:id/extras/:extra', validate({ params: idParam.extend({ extra: objectId }), body: z.object({ agree: z.boolean() }) }), async (req, res) => {
  const { id, extra } = req.valid.params;
  const { agree } = req.valid.body;
  const asked = { _id: id, user: req.user._id, status: 'In-Progress', extras: { $elemMatch: { _id: extra, state: 'asked' } } };
  const price = (await Booking.findOne(asked).select('extras').lean())?.extras.find((row) => String(row._id) === extra).price;
  const booking = price && (await Booking.findOneAndUpdate(asked, { $set: { 'extras.$.state': agree ? 'agreed' : 'refused' }, ...(agree && { $inc: { totalPrice: price, extrasPrice: price } }) }, { returnDocument: 'after' }).populate(withCaptain));
  if (!booking) throw new AppError(409, 'You have already answered that, or the visit is over.');
  await notify(booking.captain._id, `${req.user.name.split(' ')[0]} said ${agree ? 'yes' : 'no'} to ₹${price} extra.`, '/partners/desk');
  res.json(present(booking));
});

/** A link family can open without an account, until the trip is over. */
router.post('/:id/share', writeLimiter, validate({ params: idParam }), async (req, res) => {
  const mine = { _id: req.valid.params.id, user: req.user._id, bookingType: 'Ride', status: { $in: ['Confirmed', 'Arriving', 'In-Progress'] } };
  await Booking.updateOne({ ...mine, shareCode: null }, { $set: { shareCode: crypto.randomBytes(16).toString('hex') } });
  const ride = await Booking.findOne(mine).select('shareCode').lean();
  if (!ride) throw new AppError(409, 'You can share a trip once a captain has taken it.');
  res.json({ code: ride.shareCode });
});

module.exports = router;
