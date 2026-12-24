import { locale } from '../i18n';

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const inr = (value) => `₹${rupees.format(Math.round(value || 0))}`;

const zone = { timeZone: 'Asia/Kolkata' };
export const day = (value) => new Date(value).toLocaleDateString(locale, { ...zone, day: 'numeric', month: 'short', year: 'numeric' });
export const shortDay = (value) => new Date(value).toLocaleDateString(locale, { ...zone, weekday: 'short', day: 'numeric' });
export const dayAndTime = (value) => new Date(value).toLocaleString(locale, { ...zone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Today in India as YYYY-MM-DD, plus a number of days. Used for date fields. */
export const isoDay = (offset = 0) => new Date(Date.now() + 5.5 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

export const nightsBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 86_400_000);
/** 13 becomes "1 pm". */
export const clock = (hour) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`;
export const isOpen = ({ hours }, now) => !hours || (new Date(now + 5.5 * 3_600_000).getUTCHours() >= hours.opens && new Date(now + 5.5 * 3_600_000).getUTCHours() < hours.closes);

/** "about 7:45 pm" today, otherwise "by Thu 24". */
export const arrival = (eta) => (new Date(Date.parse(eta) + 5.5 * 3_600_000).toISOString().slice(0, 10) === isoDay() ? `about ${new Date(eta).toLocaleTimeString(locale, { ...zone, hour: 'numeric', minute: '2-digit' })}` : `by ${shortDay(eta)}`);

/** "Today, 4 pm to 6 pm" for a two-hour delivery time. */
export const slotText = (start) => {
  const hour = (time) => new Date(time).toLocaleTimeString(locale, { ...zone, hour: 'numeric' });
  const date = new Date(Date.parse(start) + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return `${date === isoDay() ? 'Today' : date === isoDay(1) ? 'Tomorrow' : shortDay(start)}, ${hour(start)} to ${hour(Date.parse(start) + 7_200_000)}`;
};
export const plural = (count, one, many = `${one}s`) => `${rupees.format(count)} ${count === 1 ? one : many}`;
export const shortId = (id) => String(id).slice(-6).toUpperCase();

/** Asks the photo host for a size close to what is shown, instead of the full 900 px file. */
export const photoAt = (url, width) => (url?.startsWith('https://images.unsplash.com/') ? url.replace(/([?&])w=\d+/, `$1w=${width}`) : url);
