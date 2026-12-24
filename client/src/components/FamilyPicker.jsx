import { useState } from 'react';
import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { Button, Field, Notice } from './ui';

/** Whose medicines and prescriptions are shown. An empty value is the person who is signed in. */
export default function FamilyPicker({ value, onChange }) {
  const user = useAuthStore((state) => state.user);
  const [name, setName] = useState(null);
  const keep = ({ data }) => useAuthStore.setState({ user: data.user });
  const add = useAction(async () => {
    const answer = await api.post('/auth/family', { name });
    keep(answer);
    setName(null);
    onChange(answer.data.user.family.at(-1)._id);
  });
  const remove = useAction(async () => {
    keep(await api.delete(`/auth/family/${value}`));
    onChange('');
  });
  if (!user) return null;
  const chosen = user.family?.find((one) => one._id === value);
  return (
    <section className="wrap mt-8" aria-label="Who is this for?">
      <h2 className="mb-3 text-2xl">Who is this for?</h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="chip" aria-pressed={!value} onClick={() => onChange('')}>Me</button>
        {user.family?.map((one) => <button key={one._id} type="button" className="chip" translate="no" aria-pressed={value === one._id} onClick={() => onChange(one._id)}>{one.name}</button>)}
        {name === null && (user.family?.length || 0) < 6 && <button type="button" className="link px-2" onClick={() => setName('')}>Add someone</button>}
        {chosen && <button type="button" className="link px-2" disabled={remove.busy} onClick={remove.run}>Remove {chosen.name}</button>}
      </div>
      {name !== null && <form className="mt-3 flex max-w-md items-end gap-2" onSubmit={(event) => { event.preventDefault(); add.run(); }}><Field className="min-w-0 flex-1" label="Their name" required minLength={2} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} /><Button type="submit" busy={add.busy} disabled={name.trim().length < 2}>Save</Button></form>}
      {(add.error || remove.error) && <Notice tone="error" className="mt-3">{add.error || remove.error}</Notice>}
    </section>
  );
}
