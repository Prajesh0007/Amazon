import { useEffect, useRef, useState } from 'react';
import { Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { inr, shortId } from '../lib/format';
import { useAction, useNow } from '../lib/hooks';
import { Button, Empty, Field, Notice } from './ui';

const COLUMNS = [
  ['New', (order) => order.status === 'Placed' && !order.acceptedAt],
  ['Cooking', (order) => order.status === 'Placed' && order.acceptedAt],
  ['Packed', (order) => order.status === 'Packed'],
  ['On the road', (order) => order.status === 'Out for delivery'],
];
const MINUTES = [10, 15, 20, 30, 45];

function Card({ order, onChange }) {
  const [minutes, setMinutes] = useState(20);
  const [pin, setPin] = useState('');
  const now = useNow(20_000);
  const act = useAction(async (what) => {
    if (what === 'accept') await api.post(`/orders/${order._id}/accept`, { minutes });
    else await api.patch(`/orders/${order._id}/status`, { status: what, pin: what === 'Delivered' ? pin : undefined });
    onChange();
  });
  const fresh = order.status === 'Placed' && !order.acceptedAt;
  const bringer = order.partner ? `${order.partner} ${order.status === 'Out for delivery' ? 'picked it up' : 'is coming to collect it'}` : 'Waiting for a delivery partner';
  return (
    <li className={`block-card grid gap-3 p-4 ${fresh ? '!border-hue' : ''}`}>
      <div className="flex items-baseline justify-between gap-3"><h3 className="text-xl">{shortId(order._id)}</h3><p className="text-soft tabular-nums">{Math.max(0, Math.round((now - Date.parse(order.createdAt)) / 60_000))} min ago</p></div>
      <ul>{order.items.filter((line) => !line.gone).map((line) => <li key={line.product + line.choice} className="text-lg leading-snug"><strong className="tabular-nums">{line.qty} ×</strong> {line.name}{line.choice && <span className="text-soft">, {line.choice}</span>}</li>)}</ul>
      {order.note && <p className="font-semibold">“{order.note}”</p>}
      {!fresh && <p className={order.partner ? 'font-semibold' : 'text-soft'}>{bringer}</p>}
      <p className="flex items-center justify-between gap-3"><span className="font-semibold tabular-nums">{inr(order.itemsTotal)}</span>{order.phone && <a className="link inline-flex items-center gap-1.5" href={`tel:${order.phone}`}><Phone size={16} aria-hidden="true" />{order.phone}</a>}</p>
      {act.error && <Notice tone="error">{act.error}</Notice>}
      {fresh && <>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Minutes to cook">{MINUTES.map((value) => <button key={value} type="button" className="chip" aria-pressed={minutes === value} onClick={() => setMinutes(value)}>{value} min</button>)}</div>
        <div className="flex flex-wrap gap-2 pb-1"><Button variant="primary" busy={act.busy} onClick={() => act.run('accept')}>Accept</Button><Button hold busy={act.busy} onClick={() => act.run('Cancelled')}>Decline</Button></div>
      </>}
      {order.status === 'Placed' && order.acceptedAt && <Button variant="primary" className="mb-1 justify-self-start" busy={act.busy} onClick={() => act.run('Packed')}>It is packed</Button>}
      {!order.partner && order.status === 'Packed' && <Button small className="mb-1 justify-self-start" busy={act.busy} onClick={() => act.run('Out for delivery')}>We bring it ourselves</Button>}
      {!order.partner && order.status === 'Out for delivery' && <div className="flex flex-wrap items-end gap-2 pb-1"><Field className="max-w-36" label="Customer's PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} /><Button hold variant="primary" busy={act.busy} disabled={pin.length < 4} onClick={() => act.run('Delivered')}>Delivered</Button></div>}
    </li>
  );
}

/** Every food order from the moment it arrives until it is at the door. */
export default function KitchenBoard({ orders, onChange }) {
  const live = orders.filter((order) => order.canUpdate && order.items.every((line) => line.serviceType === 'Food') && ['Placed', 'Packed', 'Out for delivery'].includes(order.status)).reverse();
  const waiting = live.filter(COLUMNS[0][1]).map((order) => order._id).join();
  const known = useRef(null);
  useEffect(() => {
    const now = new Set(waiting.split(',').filter(Boolean));
    if (known.current && [...now].some((id) => !known.current.has(id))) { navigator.vibrate?.([150, 80, 150]); toast('A new order has come in'); }
    known.current = now;
  }, [waiting]);
  if (!live.length) return <Empty title="No orders right now">Keep this page open. New orders appear here by themselves.</Empty>;
  return (
    <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map(([name, holds]) => { const list = live.filter(holds); return <section key={name}><h2 className="mb-3 flex items-baseline gap-2 text-2xl">{name}<span className="font-sans text-lg tabular-nums text-soft">{list.length}</span></h2><ul className="arrives grid gap-3">{list.map((order) => <Card key={order._id} order={order} onChange={onChange} />)}</ul></section>; })}
    </div>
  );
}
