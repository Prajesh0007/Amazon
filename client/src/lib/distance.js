/** About how far by road: the straight line and a third more. The server works fares out the same way. */
export const kmBetween = (a, b) => {
  const rad = (deg) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h)) * 1.3;
};
/** At the pace of city traffic, 20 km an hour. */
export const minutesFor = (km) => Math.max(1, Math.round(km * 3));
/** "About 2.4 km away, 7 minutes." */
export const awayText = (car, goal) => {
  if (!car || !goal) return null;
  const km = kmBetween(car, goal);
  return km < 0.15 ? 'Almost there.' : `About ${km < 1 ? km.toFixed(2) : km.toFixed(1)} km away, ${minutesFor(km)} min.`;
};
