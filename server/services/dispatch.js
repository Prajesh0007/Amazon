const { latLngToCell, gridDisk, gridDistance, cellToBoundary } = require('h3-js');
const Booking = require('../models/Booking');
const Captain = require('../models/Captain');
const env = require('../config/env');
const { notify } = require('./notices');
const { roadDistanceKm } = require('./pricing');

/*
 * Who should do a job. The earth is divided into Uber's H3 hexagons, about a kilometre across here. Every partner and
 * every job is kept with the hexagon it is in, so finding who is near means looking up a few names of hexagons in an
 * index, and never measuring the way to everybody. Only those few are then compared by distance.
 *
 * Rides and deliveries are offered: the closest rings of hexagons see a job first, and the circle grows until someone
 * takes it. Home visits are given: the best professional nearby who is free at that hour gets it.
 */
const SIZE = 8; // Hexagons whose sides are half a kilometre.
const FIRST = 3; // Rings that see a new job at once, about 3 km.
const LAST = 12; // The widest circle, about 11 km. After that everyone on duty sees it.
const VISIT_RINGS = [2, 5, 10, 20];
const MINUTES_PER_KM = 3; // City traffic, 20 km an hour.

const cellOf = (spot) => (spot?.lat && spot?.lng ? latLngToCell(spot.lat, spot.lng, SIZE) : undefined);
const edgeOf = (cell) => cellToBoundary(cell);
const ringsBetween = (a, b) => { try { return gridDistance(a, b); } catch { return Infinity; } }; // Too far apart to count.

/** How many rings of hexagons know about a job that has been waiting since then. */
const ringAt = (since) => {
  if (!env.ringSeconds) return Infinity;
  const ring = FIRST + 2 * Math.floor((Date.now() - since) / (env.ringSeconds * 1000));
  return ring > LAST ? Infinity : ring;
};
/** The moment before which a job has to be made for everyone to see it. */
const openToAll = () => new Date(Date.now() - (Math.floor((LAST - FIRST) / 2) + 1) * env.ringSeconds * 1000);

/** The part of a search that keeps to jobs near this partner. The index on `cell` answers it. */
const nearby = (place) => { const cell = cellOf(place); return { $or: [{ cell: null }, { createdAt: { $lte: openToAll() } }, ...(cell ? [{ cell: { $in: gridDisk(cell, LAST) } }] : [])] }; };
/** Whether a job from that search has already reached this partner. */
const hasReached = (job, place) => {
  const ring = ringAt(job.createdAt);
  if (!job.cell || ring === Infinity) return true;
  const cell = cellOf(place);
  return Boolean(cell) && ringsBetween(cell, job.cell) <= ring;
};

/* ---- several orders on one trip ---- */

const pathKm = (stops) => stops.slice(1).reduce((sum, stop, i) => sum + roadDistanceKm(stops[i], stop), 0);
/**
 * The extra way of fitting one more order into a trip: its shop and its door are tried at every place in the list, the
 * shop always first, and the shortest wins. With three orders at most that is a handful of sums.
 */
const detourKm = (here, stops, shop, door) => {
  const now = pathKm([here, ...stops]);
  let best = Infinity;
  for (let i = 0; i <= stops.length; i += 1) {
    const withShop = [here, ...stops.slice(0, i), shop, ...stops.slice(i)];
    for (let j = i + 2; j <= withShop.length; j += 1) best = Math.min(best, pathKm(door ? [...withShop.slice(0, j), door, ...withShop.slice(j)] : withShop));
  }
  return Math.max(0, Math.round((best - now) * 10) / 10);
};
/**
 * What an order costs this partner, in minutes. The way to the shop, or the detour when they already carry something,
 * then the time they would stand waiting for the kitchen. Orders that have waited long move up.
 */
const deliveryCost = ({ km, readyAt, createdAt }) => {
  const travel = (km ?? 20) * MINUTES_PER_KM;
  const idle = readyAt ? Math.max(0, (readyAt - Date.now()) / 60_000 - travel) : 0;
  return travel + idle * 0.5 - Math.min(30, (Date.now() - createdAt) / 60_000) * 0.4;
};

/* ---- home visits ---- */

/** Lower is better, in kilometres: a point of rating is worth 3 km, and every visit they already have that day 2 km. */
const visitCost = ({ km, rating, numRatings, busy }) => (km ?? 8) + (5 - (numRatings ? rating : 4)) * 3 + busy * 2;

/** The professionals who could do this visit, best first. */
async function candidates(visit) {
  const day = visit.scheduledFor.getTime();
  const taken = await Booking.find({ status: { $in: ['Confirmed', 'Arriving', 'In-Progress'] }, captain: { $ne: null }, scheduledFor: { $gt: new Date(day - 12 * 3_600_000), $lt: new Date(day + 12 * 3_600_000) } }).select('captain hours').lean();
  const clash = new Set(taken.filter((job) => job.hours?.some((hour) => visit.hours.includes(hour))).map((job) => String(job.captain)));
  const load = (id) => taken.filter((job) => String(job.captain) === String(id)).length;
  const barred = [visit.user, ...(visit.passedBy || [])];
  const search = async (where) => (await Captain.find({ onDuty: true, skills: visit.skill, user: { $nin: barred }, ...where }).limit(200).populate({ path: 'user', match: { role: 'captain', status: 'active' }, select: 'name' }).lean())
    .filter((one) => one.user && !clash.has(String(one.user._id)))
    .map((one) => { const km = one.place?.lat && visit.at?.lat ? roadDistanceKm(one.place, visit.at) : undefined; return { ...one, km, cost: visitCost({ ...one, km, busy: load(one.user._id) }) }; })
    .sort((a, b) => a.cost - b.cost);
  if (visit.cell) {
    // Ring by ring outwards. The first circle with someone free is enough.
    for (const rings of VISIT_RINGS) { const found = await search({ cell: { $in: gridDisk(visit.cell, rings) } }); if (found.length) return found; }
    return search({ cell: null });
  }
  return search({});
}

/** Gives a waiting visit to the best person for it. Whoever was asked for by name comes first. Answers with who got it. */
async function assignVisit(id) {
  if (!env.autoAssign) return null;
  const waiting = { _id: id, bookingType: 'HomeService', status: 'Pending', captain: null, scheduledFor: { $gt: new Date() } };
  const visit = await Booking.findOne(waiting).lean();
  if (!visit) return null;
  const passed = (visit.passedBy || []).map(String);
  const asked = visit.prefer && !passed.includes(String(visit.prefer)) ? await Captain.findOne({ user: visit.prefer, skills: visit.skill }).populate({ path: 'user', match: { role: 'captain', status: 'active' }, select: 'name' }).lean() : null;
  const list = [...(asked?.user ? [asked] : []), ...(visit.redoOf ? [] : await candidates(visit))];
  for (const { user } of list) {
    // The index on their hours refuses a second visit at the same time, even if two are given at once.
    const given = await Booking.updateOne(waiting, { $set: { captain: user._id, status: 'Confirmed' }, $push: { statusHistory: { status: 'Confirmed' } } }).catch((error) => { if (error.code !== 11000) throw error; return null; });
    if (given?.modifiedCount) {
      const when = visit.scheduledFor.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric' });
      await Promise.all([notify(user._id, `You have a new visit: ${visit.serviceName}, ${when}.`, '/partners/desk'), notify(visit.user, `${user.name.split(' ')[0]} will come for your ${visit.serviceName}, ${when}.`, '/orders?tab=bookings')]);
      return user;
    }
    if (given) return null; // Someone took it in the meantime.
  }
  return null;
}

/** Tries again for visits nobody could take, now that someone is free. */
async function assignWaiting(skills) {
  if (!env.autoAssign) return;
  const visits = await Booking.find({ bookingType: 'HomeService', status: 'Pending', captain: null, scheduledFor: { $gt: new Date() }, ...(skills && { skill: { $in: skills } }) }).sort({ scheduledFor: 1 }).limit(20).select('_id').lean();
  for (const { _id } of visits) await assignVisit(_id);
}

module.exports = { cellOf, edgeOf, ringAt, nearby, hasReached, detourKm, deliveryCost, visitCost, assignVisit, assignWaiting };
