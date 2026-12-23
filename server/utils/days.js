/** The last seven days in India, for the charts on every desk. */
const DAYS = 7;
const IST = 5.5 * 3_600_000;
const weekAgo = () => new Date(Date.now() - DAYS * 86_400_000);
const byDay = (field) => ({ $dateToString: { date: field, format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } });

/** lastDays({ orders: rows }) gives [{ date, orders }], with a zero for quiet days. */
const lastDays = (series) =>
  Array.from({ length: DAYS }, (_, i) => {
    const date = new Date(Date.now() + IST - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return Object.entries(series).reduce((day, [name, rows]) => ({ ...day, [name]: rows.find((row) => row._id === date)?.revenue || 0 }), { date });
  });

module.exports = { weekAgo, byDay, lastDays };
