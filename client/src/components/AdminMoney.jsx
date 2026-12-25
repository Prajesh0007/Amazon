import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { dayAndTime, clock, day, inr } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import { Button, Dialog, Empty, Field, Loading, Notice } from './ui';

function Settle({ row, week, onClose, onDone }) {
  const settle = useAction(async () => {
    await api.post('/admin/payouts', { person: row.person._id, kind: row.kind, week });
    toast.success('Marked as settled');
    onDone();
    onClose();
  });
  return (
    <Dialog title="Mark this week as settled?" onClose={onClose}>
      <p className="mb-4">{row.amount < 0 ? `Do this once ${row.person.name} has handed over ${inr(-row.amount)}.` : `Do this once you have paid ${row.person.name} ${inr(row.amount)}.`} This only writes it down. No money moves, and it cannot be undone.</p>
      {settle.error && <Notice tone="error" className="mb-4">{settle.error}</Notice>}
      <div className="flex flex-wrap gap-3"><Button hold variant="primary" busy={settle.busy} onClick={settle.run}>It is settled</Button><Button onClick={onClose}>Not yet</Button></div>
    </Dialog>
  );
}

/** What each finished week comes to for sellers and captains. */
export function Payouts() {
  const [back, setBack] = useState(2);
  const list = useApi('/admin/payouts', { back });
  const [asking, setAsking] = useState(null);
  return (
    <>
      <Field label="Week" className="mb-4 max-w-xs">{(control) => <select {...control} className="input" value={back} onChange={(event) => setBack(event.target.value)}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 2}>{i + 2} weeks ago</option>)}</select>}</Field>
      <p className="mb-4 text-soft">A week can be settled when the one after it is over, because shopping can come back for 7 days.</p>
      {list.error && <Notice tone="error">{list.error}</Notice>}
      {!list.data && !list.error && <Loading />}
      {list.data && !list.data.rows.length && <Empty title="Nothing to settle">Nobody sold or finished anything in the week of {day(`${list.data.week}T12:00:00+05:30`)}.</Empty>}
      {list.data?.rows.length > 0 && (
        <ul className="block-card divide-y">
          {list.data.rows.map((row) => (
            <li key={row.kind + row.person?._id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
              <span className="min-w-0 flex-1 basis-52"><strong>{row.person?.name}</strong><span className="block text-soft">{row.kind === 'seller' ? `Seller, ${row.jobs} sold` : `Captain, ${row.jobs} jobs, collected ${inr(row.collected)}`}</span></span>
              <span className="text-right"><span className="block text-xl font-semibold tabular-nums">{inr(Math.abs(row.amount))}</span><span className="text-soft">{row.amount < 0 ? 'to receive' : 'to pay'}</span></span>
              {row.settled ? <span className="font-semibold text-leaf">Settled</span> : <Button small onClick={() => setAsking(row)}>Settle</Button>}
            </li>
          ))}
        </ul>
      )}
      {asking && <Settle row={asking} week={list.data.week} onClose={() => setAsking(null)} onDone={list.reload} />}
    </>
  );
}

function Kitchen({ kitchen, onChange }) {
  const [hours, setHours] = useState(kitchen.hours || { opens: 0, closes: 24 });
  const save = useAction(async () => {
    await api.patch(`/admin/kitchens/${kitchen._id}`, hours);
    toast.success(`${kitchen.name} cooks from ${clock(hours.opens)} to ${clock(hours.closes)}`);
  });
  const [email, setEmail] = useState('');
  const give = useAction(async () => {
    await api.put(`/admin/kitchens/${kitchen._id}/owner`, { email });
    toast.success(`${kitchen.name} has its own sign-in now`);
    onChange();
  });
  const pick = (name, label, from) => <Field label={label}>{(control) => <select {...control} className="input" value={hours[name]} onChange={(event) => setHours({ ...hours, [name]: Number(event.target.value) })}>{Array.from({ length: 24 }, (_, i) => i + from).map((hour) => <option key={hour} value={hour}>{hour === 24 ? 'Midnight' : clock(hour)}</option>)}</select>}</Field>;
  return (
    <li className="block-card grid gap-4 p-5">
      <h2 className="text-2xl">{kitchen.name}</h2>
      <div className="grid grid-cols-2 gap-4">{pick('opens', 'Opens', 0)}{pick('closes', 'Closes', 1)}</div>
      {save.error && <Notice tone="error">{save.error}</Notice>}
      <Button small className="justify-self-start" busy={save.busy} onClick={save.run}>Save hours</Button>
      {!kitchen.owned && <form className="flex flex-wrap items-end gap-2 border-t pt-4" onSubmit={(event) => { event.preventDefault(); give.run(); }}><Field className="min-w-52 flex-1" label="Email of whoever runs it" hint="They get their own sign-in on the business site" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} error={give.error} /><Button small type="submit" busy={give.busy}>Give it to them</Button></form>}
    </li>
  );
}

export function Kitchens() {
  const tables = useApi('/tables/all');
  const { data, error, reload } = useApi('/products/businesses', { businessType: 'Restaurant' });
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  return (
    <>
      <ul className="roll grid gap-4 md:grid-cols-2">{data.map((kitchen) => <Kitchen key={kitchen._id} kitchen={kitchen} onChange={reload} />)}</ul>
      <h2 className="mb-3 mt-8 text-2xl">Tables booked</h2>
      {tables.data?.length ? <ul className="block-card divide-y px-5">{tables.data.map((table) => <li key={table._id} className="py-3"><strong>{dayAndTime(table.at)}, {table.kitchen?.name}</strong><span className="block text-soft">{table.user?.name}, {table.guests} {table.guests === 1 ? 'guest' : 'guests'}, <a className="link" href={`tel:${table.phone}`}>{table.phone}</a></span></li>)}</ul> : <p className="text-soft">No tables are booked.</p>}
    </>
  );
}
