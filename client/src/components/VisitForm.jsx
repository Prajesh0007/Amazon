import { useState } from 'react';
import { useGo } from './Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { inr } from '../lib/format';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import SignInGate from './SignInGate';
import { Button, Field, Notice } from './ui';
import VisitSlots from './VisitSlots';

/** Choose a day, an hour and an address for someone to come round. */
export default function VisitForm({ service, again, onDone }) {
  const saved = useAuthStore((state) => state.user?.address);
  const navigate = useGo();
  const [time, setTime] = useState(null);
  const [problem, setProblem] = useState('');
  const [address, setAddress] = useState(saved ? `${saved.address}, ${saved.city} ${saved.postalCode}` : '');

  const book = useAction(async () => {
    await api.post('/bookings/home-service', { service: service._id, scheduledFor: time.toISOString(), address, problem: problem.trim() || undefined, again });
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
        <VisitSlots onChange={setTime} />
        <Field label="Address" error={book.fields.address} hint="Flat, building, street and area">
          {(control) => <textarea {...control} className="input" required minLength={8} maxLength={240} value={address} autoComplete="street-address" onChange={(event) => setAddress(event.target.value)} />}
        </Field>
        <Field label="What is wrong? (optional)" hint="Helps them bring the right parts">
          {(control) => <textarea {...control} className="input" maxLength={300} placeholder="The kitchen tap drips all night." value={problem} onChange={(event) => setProblem(event.target.value)} />}
        </Field>
        {book.error && !book.fields.address && <Notice tone="error">{book.error}</Notice>}
        <Button type="submit" variant="primary" busy={book.busy} disabled={!time || address.trim().length < 8}>{!time ? 'Choose a time' : `Book for ${inr(service.price)}`}</Button>
        <p className="text-soft">Pay in cash after the work is done. Cancel free until someone sets off.</p>
      </form>
    </SignInGate>
  );
}
