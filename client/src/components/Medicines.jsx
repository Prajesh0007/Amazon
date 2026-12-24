import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import api from '../api/apiClient';
import { useAction, useApi } from '../lib/hooks';
import SignInGate from './SignInGate';
import { Button, Field, Notice } from './ui';

const TIMES = ['morning', 'noon', 'evening', 'night'];

function Checklist({ who }) {
  const { data: all, reload, setData } = useApi('/doses');
  const data = all?.filter((dose) => (dose.who || '') === who);
  const [name, setName] = useState('');
  const [times, setTimes] = useState(['morning']);
  const add = useAction(async () => {
    await api.post('/doses', { who: who || null, name, times });
    setName('');
    reload();
  });
  const tick = useAction(async (dose, time, taken) => {
    setData((old) => old.map((item) => (item._id === dose._id ? { ...item, taken: taken ? [...item.taken, time] : item.taken.filter((t) => t !== time) } : item)));
    await api.put(`/doses/${dose._id}/taken`, { time, taken }).catch((error) => { reload(); throw error; });
  });
  const remove = useAction(async (id) => {
    await api.delete(`/doses/${id}`);
    reload();
  });
  return (
    <>
      <ul className="divide-y">
        {data?.map((dose) => (
          <li key={dose._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <strong className="min-w-0 flex-1 basis-40 wrap-anywhere">{dose.name}</strong>
            <span className="flex flex-wrap gap-2">{dose.times.map((time) => <button key={time} type="button" className="chip capitalize" aria-pressed={dose.taken.includes(time)} onClick={() => tick.run(dose, time, !dose.taken.includes(time))}>{time}<span className="sr-only"> dose of {dose.name} taken</span></button>)}</span>
            <button type="button" onClick={() => remove.run(dose._id)} className="grid size-10 place-items-center rounded-[8px] text-soft hover:text-brick" aria-label={`Remove ${dose.name}`}><Trash2 size={18} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); add.run(); }}>
        <Field label="Medicine" required minLength={2} maxLength={60} placeholder="Vitamin D" value={name} onChange={(event) => setName(event.target.value)} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="When you take it">{TIMES.map((time) => <button key={time} type="button" className="chip capitalize" aria-pressed={times.includes(time)} onClick={() => setTimes(times.includes(time) ? times.filter((t) => t !== time) : [...times, time])}>{time}</button>)}</div>
        <Button type="submit" busy={add.busy} disabled={name.trim().length < 2 || !times.length} className="justify-self-start">Add to my day</Button>
      </form>
      {(add.error || tick.error || remove.error) && <Notice tone="error" className="mt-3">{add.error || tick.error || remove.error}</Notice>}
    </>
  );
}

export default function Medicines({ who }) {
  return (
    <section className="block-card p-5 sm:p-6">
      <h2 className="text-2xl">Today's medicines</h2>
      <p className="mb-3 mt-1 text-soft">Tick each one as you take it. The list starts fresh every day.</p>
      <SignInGate action="keep a checklist"><Checklist who={who} /></SignInGate>
    </section>
  );
}
