import { useState } from 'react';
import { isoDay, shortDay } from '../lib/format';

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const slot = (date, hour) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00+05:30`);
const label = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
const open = (date, hour) => slot(date, hour) - Date.now() > 45 * 60_000;

/** A day and an hour for a home visit. Gives back the time, or null until both are chosen. */
export default function VisitSlots({ onChange }) {
  const [days] = useState(() => Array.from({ length: 7 }, (_, i) => isoDay(i)).filter((date) => HOURS.some((hour) => open(date, hour))));
  const [date, setDate] = useState(days[0]);
  const [hour, setHour] = useState(null);
  const pick = (day, time) => {
    setDate(day);
    setHour(time);
    onChange(time === null ? null : slot(day, time));
  };
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Day</legend>
        <div className="scroll-row">
          {days.map((value) => <button key={value} type="button" className="chip" aria-pressed={date === value} onClick={() => pick(value, null)}>{shortDay(`${value}T12:00:00+05:30`)}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Arrival time</legend>
        <div key={date} className="turn-over grid grid-cols-4 gap-2 sm:grid-cols-6">
          {HOURS.map((value) => <button key={value} type="button" className="chip !justify-center !px-1 disabled:cursor-not-allowed disabled:opacity-40" disabled={!open(date, value)} aria-pressed={hour === value} onClick={() => pick(date, value)}>{label(value)}</button>)}
        </div>
      </fieldset>
    </>
  );
}
