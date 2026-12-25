/** What the sky over the city is like at this time, by the visitor's own clock: 'day', 'evening' or 'night'. */
export const skyAt = (date) => {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= 6 * 60 + 30 && minutes < 17 * 60 + 30) return 'day';
  // The hour around sunrise has the same light as the one around sunset.
  if ((minutes >= 17 * 60 + 30 && minutes < 19 * 60 + 30) || (minutes >= 5 * 60 + 30 && minutes < 6 * 60 + 30)) return 'evening';
  return 'night';
};
