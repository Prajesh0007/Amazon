import { useState } from 'react';
import { locale } from '../i18n';
import { inr } from '../lib/format';
import CountUp from './reactbits/CountUp';

/** The headline numbers on a desk. Each one counts up once, when it first comes into view. */
export function Figures({ items }) {
  return (
    <dl className="block-card grid grid-cols-2 lg:grid-cols-4">
      {items.map(({ name, value, money, note, decimals = 0 }, i) => (
        <div key={name} className={`p-4 sm:p-5 ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
          <dt className="text-soft">{name}</dt>
          <dd className="font-semibold text-3xl tabular-nums sm:text-4xl">
            <span className="sr-only">{money ? inr(value) : value.toLocaleString('en-IN')}</span>
            <span aria-hidden="true"><CountUp key={value} to={value} duration={1} separator="," prefix={money ? '₹' : ''} decimals={decimals} /></span>
          </dd>
          {note && <dd className="text-soft">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

const niceTop = (value) => {
  if (value <= 0) return 1000;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= value);
};
const short = (value) => (value >= 100_000 ? `₹${+(value / 100_000).toFixed(1)}L` : value >= 1000 ? `₹${+(value / 1000).toFixed(1)}k` : `₹${value}`);
const dayName = (date, options) => new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', ...options });

const Key = ({ color, children }) => <span className="inline-flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: color }} aria-hidden="true" />{children}</span>;

const SALES = [['orders', 'Orders'], ['bookings', 'Bookings']];

/** Money per day for a week. Two kinds are stacked, so the full height is the day's total. */
export function DailySales({ days, title = 'Sales in the last 7 days', series = SALES }) {
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);
  const top = niceTop(Math.max(...days.map((d) => series.reduce((sum, [id]) => sum + d[id], 0))));
  const ticks = [top, top / 2, 0];
  const share = (value) => `${(value / top) * 100}%`;
  return (
    <section className="block-card p-5" aria-labelledby="daily">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="daily" className="text-2xl">{title}</h2>
          {series.length > 1 && <p className="mt-1 flex flex-wrap gap-x-5">{series.map(([id, name], n) => <Key key={id} color={`var(--chart-${n + 1})`}>{name}</Key>)}</p>}
        </div>
        <button type="button" className="link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
      </div>
      {table ? (
        <table className="w-full text-left tabular-nums">
          <thead><tr className="border-b"><th scope="col" className="py-2">Day</th>{series.map(([id, name]) => <th key={id} scope="col" className="py-2 text-right">{name}</th>)}</tr></thead>
          <tbody>{days.map((d) => <tr key={d.date} className="border-b last:border-0"><th scope="row" className="py-2 font-normal">{dayName(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</th>{series.map(([id]) => <td key={id} className="py-2 text-right">{inr(d[id])}</td>)}</tr>)}</tbody>
        </table>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-x-3">
          <div className="relative h-52 w-12 text-right text-soft" aria-hidden="true">
            {ticks.map((tick) => <span key={tick} className="absolute right-0 translate-y-1/2 leading-none tabular-nums" style={{ bottom: share(tick) }}>{short(tick)}</span>)}
          </div>
          <div className="relative h-52">
            {ticks.map((tick) => <div key={tick} className="absolute inset-x-0 border-t border-line" style={{ bottom: share(tick) }} aria-hidden="true" />)}
            <ul className="absolute inset-0 grid grid-flow-col auto-cols-fr">
              {days.map((d, i) => (
                <li
                  key={d.date}
                  tabIndex={0}
                  className={`relative flex h-full flex-col items-center justify-end rounded-t-[6px] ${active === i ? 'bg-haze/70' : ''}`}
                  aria-label={`${dayName(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${series.map(([id, name]) => `${name.toLowerCase()} ${inr(d[id])}`).join(', ')}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                >
                  {/* The last kind sits on top. A gap of paper separates it from the one below. */}
                  {series.map(([id], n) => [id, n]).reverse().filter(([id]) => d[id] > 0).map(([id, n], at) => <span key={id} className={`grow-up w-6 max-w-[60%] ${at ? 'border-t-2 border-paper' : 'rounded-t-[4px]'}`} style={{ height: share(d[id]), background: `var(--chart-${n + 1})` }} />)}
                  {active === i && (
                    <div className={`block-card pointer-events-none absolute bottom-full z-10 mb-1 w-max px-3 py-2 ${i < 2 ? 'left-0' : i > 4 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`} aria-hidden="true">
                      <p className="font-semibold">{dayName(d.date, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
                      {series.map(([id, name], n) => <p key={id} className="flex justify-between gap-6"><Key color={`var(--chart-${n + 1})`}>{name}</Key><span className="tabular-nums">{inr(d[id])}</span></p>)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div />
          <div className="grid grid-flow-col auto-cols-fr pt-2 text-center text-soft" aria-hidden="true">{days.map((d) => <span key={d.date}>{dayName(d.date, { weekday: 'short' })}</span>)}</div>
        </div>
      )}
    </section>
  );
}

/** One measure across a few names. Every bar carries its own value, so no axis is needed. */
export function BarList({ title, rows, empty }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="block-card p-5">
      <h2 className="mb-4 text-2xl">{title}</h2>
      {rows.length === 0 && <p className="text-soft">{empty}</p>}
      <ul className="grid gap-3.5">
        {rows.map((row) => (
          <li key={row.name}>
            <p className="mb-1 flex justify-between gap-4"><span>{row.name}</span><span className="font-semibold tabular-nums">{inr(row.value)}</span></p>
            <div className="grow-out h-3 rounded-r-[4px]" style={{ width: `${Math.max(1, (row.value / top) * 100)}%`, background: 'var(--chart-1)' }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
