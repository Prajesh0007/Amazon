import { useRef, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { day } from '../lib/format';
import { useAction, useApi, useNow } from '../lib/hooks';
import { shrinkPicture } from '../lib/picture';
import SignInGate from './SignInGate';
import { Button, Dialog, Notice } from './ui';

const WORDS = { waiting: 'Being checked', approved: 'Approved', declined: 'Not accepted' };

/** The photo is private, so it is fetched with the person's sign-in instead of by its address. */
export function PrescriptionPhoto({ id, onClose }) {
  const [picture, setPicture] = useState(null);
  const open = useAction(async () => setPicture(URL.createObjectURL((await api.get(`/prescriptions/${id}/image`, { responseType: 'blob' })).data)));
  const started = useRef(false);
  const start = (node) => {
    if (!node || started.current) return;
    started.current = true;
    open.run();
  };
  return (
    <Dialog title="Prescription" onClose={() => { if (picture) URL.revokeObjectURL(picture); onClose(); }}>
      <div ref={start} className="grid min-h-40 place-items-center">
        {picture ? <img src={picture} alt="The prescription that was sent" className="max-h-[65dvh] rounded-[10px]" /> : <p className="text-soft">{open.error || 'Opening'}</p>}
      </div>
    </Dialog>
  );
}

function List({ who }) {
  const { data: all, reload } = useApi('/prescriptions');
  const data = all?.filter((item) => (item.who || '') === who);
  const now = useNow();
  const picker = useRef(null);
  const [shown, setShown] = useState(null);
  const send = useAction(async (file) => {
    const photo = await shrinkPicture(file).catch(() => { throw Object.assign(new Error(), { response: { data: { message: 'That file could not be opened as a picture. Try a photo instead.' } } }); });
    await api.post('/prescriptions', photo, { params: { who: who || undefined }, headers: { 'Content-Type': photo.type } });
    toast.success('Prescription sent');
    reload();
  });
  const remove = useAction(async (id) => {
    await api.delete(`/prescriptions/${id}`);
    reload();
  });
  return (
    <>
      <ul className="divide-y">
        {data?.map((item) => (
          <li key={item._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <FileText size={22} strokeWidth={1.75} className="text-hue" aria-hidden="true" />
            <span className="min-w-0 flex-1 basis-44"><strong>{item.status === 'approved' && Date.parse(item.until) < now ? 'Out of date' : WORDS[item.status]}</strong><span className="block text-soft">Sent {day(item.createdAt)}{item.until && `, good until ${day(item.until)}`}{item.note && `. ${item.note}`}</span>{item.medicines?.length > 0 && <span className="block">{item.medicines.map(({ product, left, packs }) => `${product?.name || 'A medicine no longer sold'}: ${left} of ${packs} ${packs === 1 ? 'pack' : 'packs'} left`).join('. ')}</span>}</span>
            <Button small onClick={() => setShown(item._id)}>View</Button>
            <Button hold small busy={remove.busy} onClick={() => remove.run(item._id)}>Delete</Button>
          </li>
        ))}
      </ul>
      <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { const [file] = event.target.files; event.target.value = ''; if (file) send.run(file); }} />
      <Button variant="primary" busy={send.busy} className="mt-3" onClick={() => picker.current.click()}><Upload size={18} aria-hidden="true" /> Add a photo</Button>
      {send.error && <Notice tone="error" className="mt-3">{send.error}</Notice>}
      {shown && <PrescriptionPhoto id={shown} onClose={() => setShown(null)} />}
    </>
  );
}

export default function Prescriptions({ who }) {
  return (
    <section className="block-card p-5 sm:p-6">
      <h2 className="text-2xl">Your prescriptions</h2>
      <p className="mb-3 mt-1 text-soft">Some medicines need one. Send a clear photo, and we check it before you order. Only you and the person who checks it can see it.</p>
      <SignInGate action="add a prescription"><List who={who} /></SignInGate>
    </section>
  );
}
