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
      <div><h2 className="text-2xl">{item.patient || item.user?.name}</h2>{item.patient && <p>Sent by {item.user?.name}. The prescription should name {item.patient}.</p>}<p className="text-soft">{item.user?.email}, sent {dayAndTime(item.createdAt)}</p>{item.sentBefore > 0 && <p className="font-semibold text-brick">This exact photo has been sent {item.sentBefore === 1 ? 'once' : `${item.sentBefore} times`} before.</p>}</div>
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

/** Two packs with the same ingredient are offered to customers as a cheaper choice only when both are ticked here. */
export function IngredientChecks() {
  const { data, error, reload, setData } = useApi('/prescriptions/ingredients');
  const tick = useAction(async (medicine, checked) => {
    setData((old) => old.map((one) => (one._id === medicine._id ? { ...one, saltChecked: checked } : one)));
    await api.put(`/prescriptions/ingredients/${medicine._id}`, { checked }).catch((problem) => { reload(); throw problem; });
  });
  return (
    <section className="mt-12">
      <h2 className="text-3xl">Same ingredient</h2>
      <p className="mb-4 mt-1 prose-width text-soft">Tick a medicine once you have checked its ingredient, strength and number of tablets. Customers then see the cheaper one of two that match.</p>
      {(error || tick.error) && <Notice tone="error" className="mb-3">{error || tick.error}</Notice>}
      <ul className="block-card divide-y px-5">
        {data?.map((medicine) => (
          <li key={medicine._id}><label className="flex items-center gap-3 py-3"><input type="checkbox" className="size-5 flex-none accent-[var(--hue)]" checked={Boolean(medicine.saltChecked)} onChange={(event) => tick.run(medicine, event.target.checked)} /><span className="min-w-0 flex-1"><strong className="block">{medicine.name}</strong><span className="text-soft">{medicine.salt}, {medicine.units} in a pack</span></span><span className="tabular-nums">₹{(medicine.price / medicine.units).toFixed(2)} each</span></label></li>
        ))}
      </ul>
    </section>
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
