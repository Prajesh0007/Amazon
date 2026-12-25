import { useState } from 'react';
import { useRequestKey } from '../lib/requestKey';
import { useSearchParams } from 'react-router-dom';
import { useGo } from './Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import BookingOffer from './BookingOffer';
import { useBookingOffer } from '../lib/bookingOffer';
import { day, inr, isoDay, nightsBetween, plural } from '../lib/format';
import { useAction } from '../lib/hooks';
import SignInGate from './SignInGate';
import StayCalendar from './StayCalendar';
import { Button, Field, Notice, Total } from './ui';

export default function StayForm({ stay }) {
  const [params] = useSearchParams();
  const navigate = useGo();
  const [checkIn, setCheckIn] = useState(params.get('from') || isoDay(7));
  const [checkOut, setCheckOut] = useState(params.get('to') || isoDay(9));
  const [guests, setGuests] = useState(Math.min(Number(params.get('guests')) || 2, stay.maxGuests || 2));
  const nights = nightsBetween(checkIn, checkOut);
  const valid = nights >= 1 && nights <= 30;
  const price = Math.round(stay.price * nights);
  const tax = Math.round(stay.price * nights * stay.taxRate);
  const cancelBy = checkIn && isoDay(nightsBetween(isoDay(), checkIn) - (stay.cancelDays || 0));

  const offer = useBookingOffer('Stay', price || 0);
  const request = useRequestKey();
  const book = useAction(async () => {
    await api.post('/bookings/stay', request.sign({ service: stay._id, checkIn, checkOut, guests, expectedTotal: price + tax - offer.discount, code: offer.code }));
    request.done();
    toast.success('Your stay is booked');
    navigate('/orders?tab=bookings');
  });

  return (
    <form
      id="book"
      className="block-card grid scroll-mt-28 gap-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        book.run();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Check in" type="date" required min={isoDay()} max={isoDay(364)} value={checkIn} onChange={(e) => { setCheckIn(e.target.value); if (e.target.value && nightsBetween(e.target.value, checkOut) < 1) setCheckOut(new Date(new Date(e.target.value).getTime() + 86_400_000).toISOString().slice(0, 10)); }} />
        <Field label="Check out" type="date" required min={checkIn} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} error={valid ? undefined : nights > 30 ? 'You can book up to 30 nights.' : 'Choose a day after check in.'} />
      </div>
      <StayCalendar id={stay._id} checkIn={checkIn || isoDay()} checkOut={checkOut || isoDay(1)} onPick={(from, to) => { setCheckIn(from); setCheckOut(to); }} />
      <Field label="Guests">
        {(control) => <select {...control} className="input" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>{Array.from({ length: stay.maxGuests || 2 }, (_, i) => <option key={i} value={i + 1}>{plural(i + 1, 'guest')}</option>)}</select>}
      </Field>
      {valid && <Total rows={[[plural(nights, 'night'), price], [`Tax, ${Math.round(stay.taxRate * 100)}%`, tax], offer.discount > 0 && [`Offer ${offer.code}`, `−${inr(offer.discount)}`]].filter(Boolean)} total={price + tax - offer.discount} />}
      {valid && <BookingOffer offers={offer.offers} price={price} />}
      {book.error && <Notice tone="error">{book.error}</Notice>}
      <SignInGate action="book this stay">
        <Button hold type="submit" variant="primary" busy={book.busy} disabled={!valid}>Book this stay</Button>
        <p className="text-soft">Pay the host when you arrive. {cancelBy > isoDay() ? `Cancel free until the start of ${day(`${cancelBy}T12:00:00+05:30`)}.` : 'These dates are too close to cancel for free, so be sure before you book.'}</p>
      </SignInGate>
    </form>
  );
}
