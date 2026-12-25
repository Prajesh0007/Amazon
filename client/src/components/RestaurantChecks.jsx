import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { clock, photoAt } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import { Button, Field, Notice, Photo } from './ui';

/** New and changed restaurants, before customers see them. */
export default function RestaurantChecks({ onChange }) {
  const list = useApi('/admin/restaurants');
  const [notes, setNotes] = useState({});
  const decide = useAction(async (place, approve) => {
    await api.patch(`/admin/restaurants/${place._id}`, { approve, note: notes[place._id] || undefined, seen: place.updatedAt }).catch((error) => { list.reload(); throw error; });
    toast.success(approve ? `${place.name} is open` : `${place.name} declined`);
    list.reload();
    onChange();
  });
  if (!list.data?.length && !decide.error) return list.error ? <Notice tone="error" className="mb-6">{list.error}</Notice> : null;
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-2xl">Restaurants waiting</h2>
      {decide.error && <Notice tone="error" className="mb-4">{decide.error}</Notice>}
      <ul className="grid gap-4 md:grid-cols-2">
        {list.data?.map((place) => (
          <li key={place._id} className="block-card grid gap-3 p-5 wrap-anywhere">
            <Photo src={photoAt(place.photo, 620)} className="aspect-[5/2] w-full rounded-[10px]" />
            <div><h3 className="text-2xl">{place.name}</h3><p className="text-soft">{place.tags.join(', ')}</p><p className="text-soft">{place.location?.address}, {clock(place.hours.opens)} to {clock(place.hours.closes)}</p><p className="text-soft">From {place.owner?.name}, {place.owner?.email}</p></div>
            <p>{place.description}</p>
            <Field label="Note for the owner (optional)" maxLength={200} value={notes[place._id] || ''} onChange={(event) => setNotes({ ...notes, [place._id]: event.target.value })} />
            <div className="flex flex-wrap gap-2"><Button small variant="primary" busy={decide.busy} onClick={() => decide.run(place, true)}>Open it to customers</Button><Button small busy={decide.busy} onClick={() => decide.run(place, false)}>Decline</Button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
