import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { clock, dayAndTime, isoDay, plural, shortDay } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { useRequestKey } from '../lib/requestKey';
import SignInGate from './SignInGate';
import { Button, Dialog, Field, Notice } from './ui';

const hourIn = (at) => new Date(Date.parse(at) + 5.5 * 3_600_000).getUTCHours();

export function BookTable({ kitchen, onClose, onDone }) {
  const user = useAuthStore((state) => state.user);
  const [day, setDay] = useState(isoDay());
  const [at, setAt] = useState('');
  const [guests, setGuests] = useState(2);
  const [phone, setPhone] = useState(user?.phone || '');
  const times = useApi('/tables', { kitchen: kitchen._id, day });
  const request = useRequestKey();
  const book = useAction(async () => {
    await api.post('/tables', request.sign({ kitchen: kitchen._id, at, guests, phone })).catch((error) => { times.reload(); throw error; });
    toast.success('Your table is booked');
    onDone();
    onClose();
  });
  return (
    <Dialog title={`A table at ${kitchen.name}`} onClose={onClose}>
      <SignInGate action="book a table">
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); book.run(); }}>
          <fieldset><legend className="mb-1.5 font-semibold">Day</legend><div className="scroll-row">{Array.from({ length: 7 }, (_, i) => isoDay(i)).map((value) => <button key={value} type="button" className="chip" aria-pressed={day === value} onClick={() => { setDay(value); setAt(''); }}>{shortDay(`${value}T12:00:00+05:30`)}</button>)}</div></fieldset>
          <Field label="Guests">{(control) => <select {...control} className="input" value={guests} onChange={(event) => { setGuests(Number(event.target.value)); setAt(''); }}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{plural(n, 'guest')}</option>)}</select>}</Field>
          <fieldset>
            <legend className="mb-1.5 font-semibold">Time</legend>
            <div className="flex flex-wrap gap-2">{times.data?.map((time) => <button key={time.at} type="button" className="chip disabled:opacity-40" disabled={time.left < guests} aria-pressed={at === time.at} onClick={() => setAt(time.at)}>{clock(hourIn(time.at))}</button>)}</div>
            {times.data?.length === 0 && <p className="text-soft">No more tables on this day.</p>}
            {times.error && <Notice tone="error">{times.error}</Notice>}
          </fieldset>
          <Field label="Mobile number" type="tel" autoComplete="tel" inputMode="tel" required value={phone} error={book.fields.phone} onChange={(event) => setPhone(event.target.value)} />
          {book.error && !book.fields.phone && <Notice tone="error">{book.error}</Notice>}
          <Button hold type="submit" variant="primary" busy={book.busy} disabled={!at}>{at ? 'Book this table' : 'Choose a time'}</Button>
          <p className="text-soft">The table is yours for two hours. Nothing to pay now.</p>
        </form>
      </SignInGate>
    </Dialog>
  );
}

/** Tables this person has kept. */
export function MyTables({ list }) {
  const cancel = useAction(async (id) => {
    await api.post(`/tables/${id}/cancel`);
    toast('Table cancelled');
    list.reload();
  });
  if (!list.data?.length) return null;
  return (
    <section className="wrap mt-8">
      <h2 className="mb-3 text-2xl">Your tables</h2>
      <ul className="block-card divide-y px-5">
        {list.data.map((table) => <li key={table._id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><strong>{table.kitchen.name}</strong><span className="block text-soft">{dayAndTime(table.at)}, {plural(table.guests, 'guest')}</span><span className="block text-soft">{table.kitchen.location?.address}</span></span><Button hold small busy={cancel.busy} onClick={() => cancel.run(table._id)}>Cancel</Button></li>)}
      </ul>
      {cancel.error && <Notice tone="error" className="mt-3">{cancel.error}</Notice>}
    </section>
  );
}
