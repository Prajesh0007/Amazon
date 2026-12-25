import { useState } from 'react';
import { useGo } from './Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { inr } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import BookingOffer from './BookingOffer';
import { useBookingOffer } from '../lib/bookingOffer';
import PhotoPicker from './PhotoPicker';
import { useRequestKey } from '../lib/requestKey';
import PinPicker from './PinPicker';
import SignInGate from './SignInGate';
import { Button, Field, Notice } from './ui';
import VisitSlots from './VisitSlots';

/** Choose a day, an hour and an address for someone to come round. */
export default function VisitForm({ service, again, onDone }) {
  const saved = useAuthStore((state) => state.user?.address);
  const navigate = useGo();
  const [time, setTime] = useState(null);
  const [problem, setProblem] = useState('');
  const [worker, setWorker] = useState('');
  const user = useAuthStore((state) => state.user);
  const workers = useApi(user && !again ? '/bookings/workers' : null, { skill: service.category }).data;
  const [photos, setPhotos] = useState([]);
  const [address, setAddress] = useState(saved ? `${saved.address}, ${saved.city} ${saved.postalCode}` : '');

  const [at, setAt] = useState(user?.address?.at);
  const offer = useBookingOffer('HomeService', again ? 0 : service.price);
  const request = useRequestKey();
  const book = useAction(async () => {
    const { data } = await api.post('/bookings/home-service', request.sign({ expectedTotal: again ? undefined : service.price - offer.discount, code: again ? undefined : offer.code, service: service._id, scheduledFor: time.toISOString(), address, at, problem: problem.trim() || undefined, again, worker: worker || undefined, photos }));
    request.done();
    toast.success(data.worker ? `${data.worker} will come to you` : 'Visit booked. We are finding someone for you.');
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
        <VisitSlots onChange={setTime} />
        {workers?.length > 0 && (
          <Field label="Who should come?" hint={worker ? 'If they are busy then, we send the next best person.' : undefined} error={book.fields.worker}>
            {(control) => <select {...control} className="input" value={worker} onChange={(event) => setWorker(event.target.value)}><option value="">The best person near me</option>{workers.map((person) => <option key={person._id} value={person._id}>{person.name}, {person.numRatings ? `rated ${person.rating.toFixed(1)} by ${person.numRatings}` : 'no ratings yet'}</option>)}</select>}
          </Field>
        )}
        <Field label="Address" error={book.fields.address} hint="Flat, building, street and area">
          {(control) => <textarea {...control} className="input" required minLength={8} maxLength={240} value={address} autoComplete="street-address" onChange={(event) => setAddress(event.target.value)} />}
        </Field>
        <PinPicker value={at} onChange={setAt} note="We send someone close by, and you can watch them come." />
        <Field label="What is wrong? (optional)" hint="Helps them bring the right parts">
          {(control) => <textarea {...control} className="input" maxLength={300} placeholder="The kitchen tap drips all night." value={problem} onChange={(event) => setProblem(event.target.value)} />}
        </Field>
        {user && <PhotoPicker label="Photos of the problem (optional)" note="Whoever takes the job sees them." max={3} value={photos} onChange={setPhotos} />}
        {!again && <BookingOffer offers={offer.offers} price={service.price} />}
        {book.error && !book.fields.address && <Notice tone="error">{book.error}</Notice>}
        <Button hold type="submit" variant="primary" busy={book.busy} disabled={!time || address.trim().length < 8}>{!time ? 'Choose a time' : `Book for ${inr(service.price - offer.discount)}`}</Button>
        <p className="text-soft">Pay in cash after the work is done. Cancel free until someone sets off.</p>
      </form>
    </SignInGate>
  );
}
