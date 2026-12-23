import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { inr, isoDay, shortDay } from '../lib/format';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import SignInGate from './SignInGate';
import { Button, Field, Notice } from './ui';

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const slot = (date, hour) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00+05:30`);
const label = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
const open = (date, hour) => slot(date, hour) - Date.now() > 45 * 60_000;

/** Choose a day, an hour and an address for someone to come round. */
export default function VisitForm({ service, onDone }) {
  const saved = useAuthStore((state) => state.user?.address);
  const navigate = useNavigate();
  const [days] = useState(() => Array.from({ length: 7 }, (_, i) => isoDay(i)).filter((date) => HOURS.some((hour) => open(date, hour))));
  const [date, setDate] = useState(days[0]);
  const [hour, setHour] = useState(null);
  const [address, setAddress] = useState(saved ? `${saved.address}, ${saved.city} ${saved.postalCode}` : '');

  const book = useAction(async () => {
    await api.post('/bookings/home-service', { service: service._id, scheduledFor: slot(date, hour).toISOString(), address });
    toast.success('Visit booked');
    onDone?.();
    navigate('/orders?tab=bookings');
  });

  return (
    <SignInGate action="book a visit">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          book.run();
        }}
      >
        <fieldset>
          <legend className="mb-1.5 font-semibold">Day</legend>
          <div className="scroll-row">
            {days.map((value) => <button key={value} type="button" className="chip" aria-pressed={date === value} onClick={() => { setDate(value); setHour(null); }}>{shortDay(`${value}T12:00:00+05:30`)}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 font-semibold">Arrival time</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {HOURS.map((value) => <button key={value} type="button" className="chip !justify-center !px-1 disabled:cursor-not-allowed disabled:opacity-40" disabled={!open(date, value)} aria-pressed={hour === value} onClick={() => setHour(value)}>{label(value)}</button>)}
          </div>
        </fieldset>
        <Field label="Address" error={book.fields.address} hint="Flat, building, street and area">
          {(control) => <textarea {...control} className="input" required minLength={8} maxLength={240} value={address} autoComplete="street-address" onChange={(event) => setAddress(event.target.value)} />}
        </Field>
        {book.error && !book.fields.address && <Notice tone="error">{book.error}</Notice>}
        <Button type="submit" variant="primary" busy={book.busy} disabled={hour === null || address.trim().length < 8}>{hour === null ? 'Choose a time' : `Book for ${inr(service.price)}`}</Button>
        <p className="text-soft">Pay in cash after the work is done. Cancel free until someone sets off.</p>
      </form>
    </SignInGate>
  );
}
