import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { clock, dayAndTime } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import PhotoPicker from './PhotoPicker';
import PinPicker from './PinPicker';
import { Button, Field, Loading, Notice } from './ui';

const START = { name: '', description: '', tags: [], photo: '', location: { address: '' }, hours: { opens: 10, closes: 22 }, avgCostForTwo: '', avgDeliveryTime: '30 mins', seats: 0, closed: false };

function Form({ place, onSaved }) {
  const from = place || START;
  const [form, setForm] = useState({ name: from.name, description: from.description, tags: from.tags.join(', '), photos: from.photo ? [from.photo] : [], address: from.location?.address || '', at: from.location?.coordinates?.lat ? from.location.coordinates : undefined, opens: from.hours?.opens ?? 10, closes: from.hours?.closes ?? 22, avgCostForTwo: from.avgCostForTwo, minutes: parseInt(from.avgDeliveryTime, 10) || 30, seats: from.seats || 0, closed: Boolean(from.closed) });
  const save = useAction(async () => {
    const { photos, tags, ...rest } = form;
    const { data } = await api.put('/seller/restaurant', { ...rest, photo: photos[0], tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean), avgCostForTwo: Number(form.avgCostForTwo), minutes: Number(form.minutes), seats: Number(form.seats) });
    toast.success(data.review ? 'Sent to be checked. It opens once approved.' : 'Restaurant saved');
    onSaved();
  });
  const bind = (name) => ({ value: form[name], error: save.fields[name], onChange: (event) => setForm((old) => ({ ...old, [name]: event.target.value })) });
  const hour = (name, label, start) => <Field label={label} error={save.fields[name]}>{(control) => <select {...control} className="input" value={form[name]} onChange={(event) => setForm((old) => ({ ...old, [name]: Number(event.target.value) }))}>{Array.from({ length: 24 }, (_, i) => i + start).map((value) => <option key={value} value={value}>{clock(value)}</option>)}</select>}</Field>;
  return (
    <form className="block-card grid gap-4 p-5 sm:grid-cols-2 sm:p-6" onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <Field label="Name of the restaurant" required minLength={3} maxLength={60} {...bind('name')} />
      <Field label="What you cook" hint="With commas between" placeholder="Biryani, North Indian" required {...bind('tags')} />
      <Field className="sm:col-span-2" label="Description" error={save.fields.description}>{(control) => <textarea {...control} className="input" required minLength={10} maxLength={500} value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} />}</Field>
      <PhotoPicker label="Photo of the restaurant" note="Shown at the top of your page." max={1} value={form.photos} onChange={(photos) => setForm((old) => ({ ...old, photos }))} error={save.fields.photo} />
      <Field className="sm:col-span-2" label="Address" required minLength={5} maxLength={200} {...bind('address')} />
      <PinPicker className="sm:col-span-2" label="Mark the restaurant on the map (optional)" note="Customers then see where their food comes from." value={form.at} onChange={(at) => setForm((old) => ({ ...old, at }))} />
      {hour('opens', 'Opens', 0)}{hour('closes', 'Closes', 1)}
      <Field label="Price for two in rupees" type="number" min="50" max="20000" required {...bind('avgCostForTwo')} />
      <Field label="Minutes until it arrives" type="number" min="5" max="180" required {...bind('minutes')} />
      <Field label="Seats for guests" hint="0 if nobody eats there" type="number" min="0" max="500" {...bind('seats')} />
      <label className="flex items-center gap-2.5 self-center"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={form.closed} onChange={(event) => setForm((old) => ({ ...old, closed: event.target.checked }))} /> Take no orders for now</label>
      {save.error && <Notice tone="error" className="sm:col-span-2">{save.error}</Notice>}
      <Button type="submit" variant="primary" busy={save.busy} disabled={!form.photos.length} className="justify-self-start">{place ? 'Save restaurant' : 'Open restaurant'}</Button>
      <p className="text-soft sm:col-span-2">A new name, photo, description or address is checked again, and the page is hidden until then. Hours, prices and seats change at once.</p>
    </form>
  );
}

/** A seller's own restaurant: how it looks, and who is coming. */
export default function RestaurantDesk({ onAddDish }) {
  const { data, error, loading, reload } = useApi('/seller/restaurant');
  const tables = useApi('/seller/tables');
  if (error) return <Notice tone="error">{error}</Notice>;
  if (loading && data === null) return <Loading />;
  return (
    <div className="grid gap-6">
      {data && (
        <div className="block-card flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0"><h2 className="text-2xl wrap-anywhere">{data.name}</h2><p className={data.review === 'declined' ? 'font-semibold text-brick' : 'font-semibold'}>{data.review === 'waiting' ? 'Being checked, not open yet' : data.review === 'declined' ? `Not approved. ${data.reviewNote || ''} Change it and save to try again.` : data.closed ? 'Not taking orders right now' : 'Open to customers'}</p></div>
          <div className="flex flex-wrap gap-2">{!data.review && <Button to={`/restaurant/${data._id}`}>See the page</Button>}<Button variant="primary" onClick={onAddDish}>Add a dish</Button></div>
        </div>
      )}
      {!data && <p className="text-lg">Open your own restaurant. It gets a page with your menu, and customers order from it.</p>}
      <Form key={data?.updatedAt || 'new'} place={data} onSaved={reload} />
      {data?.seats > 0 && <section><h2 className="mb-3 text-2xl">Tables booked</h2>{tables.data?.length ? <ul className="block-card divide-y px-5">{tables.data.map((table) => <li key={table._id} className="py-3"><strong>{dayAndTime(table.at)}</strong><span className="block text-soft">{table.user?.name}, {table.guests} {table.guests === 1 ? 'guest' : 'guests'}, <a className="link" href={`tel:${table.phone}`}>{table.phone}</a></span></li>)}</ul> : <p className="text-soft">No tables are booked.</p>}</section>}
    </div>
  );
}
