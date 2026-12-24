import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { dayAndTime } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import { PrescriptionPhoto } from './Prescriptions';
import { Button, Empty, Field, Loading, Notice } from './ui';

function Check({ item, strict, onDone }) {
  const [packs, setPacks] = useState({}); // Packs allowed, by medicine. Empty means it is not on the prescription.
  const [note, setNote] = useState('');
  const [shown, setShown] = useState(false);
  const medicines = Object.entries(packs).filter(([, count]) => count !== '').map(([product, count]) => ({ product, packs: Number(count) }));
  const decide = useAction(async (approve) => {
    await api.patch(`/prescriptions/${item._id}`, { approve, note: note || undefined, medicines: approve ? medicines : undefined });
    toast.success(approve ? 'Approved for 90 days' : 'Declined');
    onDone();
  });
  return (
    <li className="block-card grid gap-3 p-5">
      <div><h2 className="text-2xl">{item.user?.name}</h2><p className="text-soft">{item.user?.email}, sent {dayAndTime(item.createdAt)}</p>{item.sentBefore > 0 && <p className="font-semibold text-brick">This exact photo has been sent {item.sentBefore === 1 ? 'once' : `${item.sentBefore} times`} before.</p>}</div>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Packs written on it</legend>
        <div className="grid gap-2">
          {strict.map((medicine) => (
            <label key={medicine._id} className="flex items-center justify-between gap-3">{medicine.name}
              <input type="number" className="input !w-20 flex-none" min="1" max="20" inputMode="numeric" value={packs[medicine._id] ?? ''} onChange={(event) => setPacks({ ...packs, [medicine._id]: event.target.value })} />
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Note for the customer (optional)" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
      {decide.error && <Notice tone="error">{decide.error}</Notice>}
      <div className="flex flex-wrap gap-2"><Button small onClick={() => setShown(true)}>Open the photo</Button><Button small variant="primary" busy={decide.busy} disabled={!medicines.length} onClick={() => decide.run(true)}>Approve</Button><Button small busy={decide.busy} onClick={() => decide.run(false)}>Decline</Button></div>
      {shown && <PrescriptionPhoto id={item._id} onClose={() => setShown(false)} />}
    </li>
  );
}

export default function PrescriptionChecks() {
  const list = useApi('/prescriptions/waiting');
  const strict = useApi('/prescriptions/medicines');
  const error = list.error || strict.error;
  if (error) return <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={() => { list.reload(); strict.reload(); }}>Try again</Button></Notice>;
  if (!list.data || !strict.data) return <Loading />;
  if (!list.data.length) return <Empty title="No prescriptions waiting">New photos appear here. Only a registered pharmacist should approve them.</Empty>;
  return (
    <>
      <p className="mb-4">Only a registered pharmacist should approve these. Check the name, the date and the doctor's signature. Leave a medicine empty if it is not written there.</p>
      <ul className="roll grid gap-4 md:grid-cols-2">{list.data.map((item) => <Check key={item._id} item={item} strict={strict.data} onDone={list.reload} />)}</ul>
    </>
  );
}
