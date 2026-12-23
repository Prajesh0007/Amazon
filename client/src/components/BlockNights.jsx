import { useState } from 'react';
import api from '../api/apiClient';
import { isoDay, shortDay } from '../lib/format';
import { useAction } from '../lib/hooks';
import { Button, Dialog, Field, Notice } from './ui';

/** Nights a host keeps free. */
export default function BlockNights({ product, onClose, onDone }) {
  const [from, setFrom] = useState(isoDay(1));
  const [to, setTo] = useState(isoDay(2));
  const [blocked, setBlocked] = useState((product.blocked || []).filter((night) => night >= isoDay()));
  const save = useAction(async (block) => {
    setBlocked((await api.put(`/seller/products/${product._id}/blocked`, { from, to, blocked: block })).data.blocked);
    onDone();
  });
  return (
    <Dialog title={`Free nights at ${product.name}`} onClose={onClose}>
      <div className="grid gap-4">
        <p>Nobody new can book these nights. Guests who already have still come.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First night" type="date" min={isoDay()} value={from} onChange={(event) => setFrom(event.target.value)} />
          <Field label="Open again on" type="date" min={from} value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3"><Button variant="primary" busy={save.busy} onClick={() => save.run(true)}>Block these nights</Button><Button busy={save.busy} onClick={() => save.run(false)}>Open these nights</Button></div>
        {save.error && <Notice tone="error">{save.error}</Notice>}
        <p>{blocked.length ? `Blocked: ${blocked.map((night) => shortDay(`${night}T12:00:00+05:30`)).join(', ')}` : 'No nights are blocked.'}</p>
      </div>
    </Dialog>
  );
}
