import { useState } from 'react';
import { locale } from '../i18n';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isoDay } from '../lib/format';
import { useApi } from '../lib/hooks';

const iso = (date) => date.toISOString().slice(0, 10);
const next = (day, days = 1) => iso(new Date(Date.parse(day) + days * 86_400_000));
const monthOf = (day) => `${day.slice(0, 7)}-01`;
const spoken = (day) => new Date(day).toLocaleDateString(locale, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** Press the first day, then the last. Full nights are crossed out, and a stay cannot run across one. */
export default function StayCalendar({ id, checkIn, checkOut, onPick }) {
  const { data } = useApi(`/bookings/stay-nights/${id}`);
  const [month, setMonth] = useState(monthOf(checkIn));
  const [choosingEnd, setChoosingEnd] = useState(false);
  const full = new Set(data);
  const first = new Date(month);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const blocked = [...full].sort().find((night) => night >= checkIn);
  const today = isoDay();

  const allowed = (day) => {
    if (choosingEnd && day > checkIn) return !blocked || day <= blocked;
    return day >= today && !full.has(day);
  };
  const press = (day) => {
    if (choosingEnd && day > checkIn) {
      onPick(checkIn, day);
      setChoosingEnd(false);
    } else {
      onPick(day, next(day));
      setChoosingEnd(true);
    }
  };
  const move = (by) => setMonth(iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1))));

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="chip !px-2" disabled={month <= monthOf(today)} onClick={() => move(-1)} aria-label="Earlier month"><ChevronLeft size={18} aria-hidden="true" /></button>
        <p className="text-lg font-semibold" aria-live="polite">{first.toLocaleDateString(locale, { timeZone: 'UTC', month: 'long', year: 'numeric' })}</p>
        <button type="button" className="chip !px-2" disabled={month >= monthOf(isoDay(364))} onClick={() => move(1)} aria-label="Later month"><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <div key={month} className="turn-over grid grid-cols-7 gap-1 text-center tabular-nums">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((name) => <span key={name} className="text-base text-soft" aria-hidden="true">{name}</span>)}
        {Array.from({ length: days }, (_, i) => {
          const day = next(month, i);
          const ends = day === checkIn || day === checkOut;
          return (
            <button key={day} type="button" disabled={!allowed(day)} onClick={() => press(day)} aria-pressed={ends} aria-label={`${spoken(day)}${full.has(day) ? ', full' : ''}`} style={i ? undefined : { gridColumnStart: ((first.getUTCDay() + 6) % 7) + 1 }}
              className={`grid h-10 place-items-center rounded-[8px] disabled:opacity-40 ${full.has(day) ? 'line-through' : ''} ${ends ? 'bg-hue font-semibold text-paper' : day > checkIn && day < checkOut ? 'bg-hue/15' : 'enabled:hover:bg-haze'}`}>{i + 1}</button>
          );
        })}
      </div>
      <p className="mt-2 text-base text-soft">{choosingEnd ? 'Now press the day you leave.' : 'Press the day you arrive. Crossed-out nights are full.'}</p>
    </div>
  );
}
