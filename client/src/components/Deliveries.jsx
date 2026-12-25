import { useState } from 'react';
import { Check, MapPin, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { dayAndTime, inr, plural } from '../lib/format';
import { useAction } from '../lib/hooks';
import { serviceById } from '../lib/services';
import RideMap from './RideMap';
import ShareWhere from './ShareWhere';
import { Button, Field, Notice } from './ui';

const STEPS = ['Accepted', 'Collected', 'Delivered'];
const doorOnMap = (at) => `https://www.openstreetmap.org/?mlat=${at.lat}&mlon=${at.lng}#map=17/${at.lat}/${at.lng}`;
const Pin = ({ value, onChange, whose }) => <Field className="max-w-44" label={`${whose} PIN`} inputMode="numeric" autoComplete="off" maxLength={4} value={value} onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))} />;

/** An order this partner is bringing, from the shop's counter to the customer's door. */
export function Delivery({ order, onChange }) {
  const [pin, setPin] = useState('');
  const out = order.status === 'Out for delivery';
  const act = useAction(async (what) => {
    const { data } = await api.post(`/deliveries/${order._id}/${what}`, what === 'deliver' ? { pin } : undefined);
    if (what === 'deliver') toast.success(`Delivered. You earned ${inr(data.pay)}`);
    if (what === 'release') toast('Given back. Someone else can take it.');
    onChange();
  });
  const name = order.kinds.map((kind) => serviceById(kind).name).join(' and ');
  const to = order.at?.lat ? { ...order.at, address: order.to } : null;
  const from = order.from.lat ? { ...order.from, address: order.from.name } : null;
  return (
    <li data-hue={order.kinds[0]} className="block-card overflow-hidden">
      {(from || to) && <div className="h-56"><RideMap pickup={from} drop={to} words={['Collect at', 'Their door']} /></div>}
      <div className="grid gap-3 p-5">
        <ol className="flex gap-2" aria-label="How far it is">{STEPS.map((step, i) => <li key={step} className={`flex flex-1 items-center gap-1.5 border-t-4 pt-2 font-semibold ${i <= (out ? 1 : 0) ? 'border-hue' : 'border-line text-soft'}`}>{i <= (out ? 1 : 0) && <Check size={17} className="text-hue" aria-hidden="true" />}{step}</li>)}</ol>
        <h3 className="text-2xl">{name} for {order.customer}</h3>
        {out ? <p className="text-lg wrap-anywhere">{order.to}</p> : <p className="text-lg wrap-anywhere">Collect at {order.from.name}{order.from.address && `, ${order.from.address}`}</p>}
        <ul className="text-soft">{order.items.map((line, i) => <li key={i}>{line.qty} × {line.name}{line.choice && `, ${line.choice}`}</li>)}</ul>
        {order.note && <p>“{order.note}”</p>}
        {order.slot && <p className="font-semibold">Wanted from {dayAndTime(order.slot)}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {order.phone && <a className="link inline-flex items-center gap-1.5" href={`tel:${order.phone}`}><Phone size={17} aria-hidden="true" /> {order.phone}</a>}
          {to && <a className="link inline-flex items-center gap-1.5" target="_blank" rel="noreferrer" href={doorOnMap(to)}><MapPin size={17} aria-hidden="true" /> Open their door on the map</a>}
        </div>
        <ShareWhere start path={`/orders/${order._id}/location`} who={order.customer} />
        {out && <Pin whose="Customer's" value={pin} onChange={setPin} />}
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <p><span className="text-2xl font-semibold tabular-nums">{inr(order.pay)}</span> <span className="text-soft">for you, {order.online ? 'already paid online' : <>collect {inr(order.collect)}</>}</span></p>
        <div className="flex flex-wrap gap-3 pb-1">
          {out ? <Button hold variant="primary" busy={act.busy} disabled={pin.length < 4} onClick={() => act.run('deliver')}>I handed it over</Button>
            : <Button hold variant="primary" busy={act.busy} disabled={order.status === 'Placed'} onClick={() => act.run('collect')}>{order.status === 'Placed' ? (order.accepted ? 'The shop is packing it' : 'Waiting for the shop to accept') : 'I have collected it'}</Button>}
          {!out && <Button hold busy={act.busy} onClick={() => act.run('release')}>I cannot bring it</Button>}
        </div>
      </div>
    </li>
  );
}

/** Guests this partner will meet with the keys. */
export function Arrival({ stay, onChange }) {
  const [pin, setPin] = useState('');
  const act = useAction(async (what) => {
    await api.post(`/deliveries/stays/${stay._id}/${what}`, what === 'done' ? { pin } : undefined);
    if (what === 'done') toast.success(`Done. You earned ${inr(stay.pay)}`);
    onChange();
  });
  return (
    <li data-hue="Stay" className="block-card grid content-start gap-3 p-5">
      <h3 className="text-2xl">Meet {stay.guest} at {stay.name}</h3>
      <p>{stay.place}, {dayAndTime(stay.checkIn).split(',')[0]}{stay.hour !== undefined && `, from ${stay.hour}:00`}. {plural(stay.guests, 'guest')}.</p>
      {stay.directions && <p className="text-soft wrap-anywhere">{stay.directions}</p>}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {stay.phone && <a className="link inline-flex items-center gap-1.5" href={`tel:${stay.phone}`}><Phone size={17} aria-hidden="true" /> {stay.phone}</a>}
        {stay.at?.lat && <a className="link inline-flex items-center gap-1.5" target="_blank" rel="noreferrer" href={doorOnMap(stay.at)}><MapPin size={17} aria-hidden="true" /> Open it on the map</a>}
      </div>
      <Pin whose="Guest's" value={pin} onChange={setPin} />
      {act.error && <Notice tone="error">{act.error}</Notice>}
      <div className="flex flex-wrap gap-3 pb-1"><Button hold variant="primary" busy={act.busy} disabled={pin.length < 4} onClick={() => act.run('done')}>They have the keys</Button><Button hold busy={act.busy} onClick={() => act.run('release')}>I cannot come</Button></div>
    </li>
  );
}
