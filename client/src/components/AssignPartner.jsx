import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { useAction, useApi } from '../lib/hooks';
import { Button, Dialog, Empty, Loading, Notice } from './ui';

/** Lets an admin choose who brings an order or does a home visit. `path` is 'orders' or 'bookings'. */
export default function AssignPartner({ path, id, service, onClose, onDone }) {
  const { data, error } = useApi(`/admin/service/${service}`);
  const [chosen, setChosen] = useState('');
  const give = useAction(async () => {
    await api.post(`/admin/${path}/${id}/assign`, { partner: chosen });
    toast.success(`${data.partners.find((row) => row.userId === chosen).name} has it now`);
    onDone();
    onClose();
  });
  const partners = data && [...data.partners].sort((a, b) => b.onDuty - a.onDuty || a.carrying - b.carrying);
  return (
    <Dialog title="Choose a partner" onClose={onClose}>
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {partners?.length === 0 && <Empty title="Nobody does this yet">Give a partner this kind of work under People, then Jobs.</Empty>}
      {partners?.length > 0 && <>
        <ul className="grid gap-2">{partners.map((row) => <li key={row._id}><label className={`flex cursor-pointer items-center gap-3 rounded-[12px] border p-3 ${chosen === row.userId ? 'border-hue' : ''}`}><input type="radio" name="partner" className="size-5 accent-[var(--hue)]" checked={chosen === row.userId} onChange={() => setChosen(row.userId)} /><span className="min-w-0 flex-1"><strong className="block">{row.name}</strong><span className="text-soft">{row.onDuty ? 'On duty' : 'Off duty'}, carrying {row.carrying}{row.numRatings > 0 && `, rated ${row.rating.toFixed(1)}`}</span></span></label></li>)}</ul>
        {give.error && <Notice tone="error" className="mt-3">{give.error}</Notice>}
        <Button variant="primary" className="mt-4" busy={give.busy} disabled={!chosen} onClick={give.run}>Give it to them</Button>
      </>}
    </Dialog>
  );
}
