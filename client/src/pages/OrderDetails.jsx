import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Link, useGo } from '../components/Link';
import { Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Photo, Status, Total } from '../components/ui';
import { arrival, day, dayAndTime, inr, photoAt, shortId, slotText } from '../lib/format';
import LiveMap from '../components/LiveMap';
import { kmBetween, minutesFor } from '../lib/distance';
import { useAction, useApi, useInterval, useNow, useTitle } from '../lib/hooks';
import useCartStore from '../store/useCartStore';
import Scene from '../three/Scene';

const STEPS = ['Placed', 'Packed', 'Out for delivery', 'Delivered'];
/** What the customer reads at each step. The shop saying yes is a step of its own. */
const TRAIL = { Placed: 'Order placed', Accepted: 'Accepted by the shop', Packed: 'Packed', 'Out for delivery': 'Picked up by your delivery partner', Delivered: 'Delivered' };
const LIVE = ['Placed', 'Packed', 'Out for delivery'];
const isFood = (order) => order.orderItems.some((line) => line.serviceType === 'Food');

/** One sentence about this very moment. */
const nowText = (order) => {
  const place = isFood(order) ? 'restaurant' : 'shop';
  const who = order.bringer?.name;
  if (order.status === 'Out for delivery') return who ? `${who} has your order and is on the way` : 'Your order is on the way';
  if (order.status === 'Packed') return who ? `Packed. ${who} is coming to collect it` : 'Packed. Waiting for a delivery partner';
  if (order.acceptedAt) return `${isFood(order) ? 'Being cooked' : 'Being packed'}${who ? `. ${who} will bring it` : ''}`;
  return `Waiting for the ${place} to accept`;
};
/** Minutes until it is at the door: from the partner's phone once it is on the road, from the plan before that. */
const minutesLeft = (order, now) => {
  const { driverAt, shippingAddress: { at } } = order;
  if (order.status === 'Out for delivery' && driverAt && at?.lat && now - Date.parse(driverAt.at) < 90_000) return minutesFor(kmBetween(driverAt, at));
  return Math.max(1, Math.round((Date.parse(order.eta) - now) / 60_000));
};

function Now({ order }) {
  const now = useNow(10_000);
  const minutes = order.eta && !order.slot ? minutesLeft(order, now) : null;
  return (
    <section className="stage mb-6 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-[22px] px-6 py-5 sm:px-8" aria-live="polite">
      {minutes !== null && minutes < 180 && <p className="text-6xl font-semibold leading-none tabular-nums">{minutes}<span className="ml-2 text-2xl font-normal">min</span></p>}
      <p className="flex min-w-0 flex-1 items-center gap-2.5 text-xl font-semibold"><span className="live-dot flex-none" aria-hidden="true" />{nowText(order)}</p>
    </section>
  );
}

const RETURN_DAYS = 7;
const canReturn = (order) => order.status === 'Delivered' && !order.returnRequest && order.orderItems.every((line) => line.serviceType === 'Shopping') && order.orderItems.some((line) => !line.gone) && Date.now() - Date.parse(order.deliveredAt) < RETURN_DAYS * 86_400_000;
const RETURN_WORDS = { asked: 'You asked to return this. The seller will answer soon.', accepted: 'Your return was accepted and your money is on its way back.', declined: 'The seller did not accept this return.' };

function AskReturn({ order, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const lines = order.orderItems.map((line, index) => ({ ...line, index })).filter((line) => !line.gone);
  const [items, setItems] = useState(lines.length === 1 ? [lines[0].index] : []);
  const ask = useAction(async () => {
    onDone((await api.post(`/orders/${order._id}/return`, { reason, items })).data);
    toast('Return requested');
    onClose();
  });
  return (
    <Dialog title="Return something" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); ask.run(); }}>
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 font-semibold">What do you want to send back?</legend>
          {lines.map((line) => <label key={line.index} className="flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={items.includes(line.index)} onChange={(event) => setItems(event.target.checked ? [...items, line.index] : items.filter((index) => index !== line.index))} /> {line.qty} × {line.name}{line.choice && `, ${line.choice}`}</label>)}
        </fieldset>
        <Field label="What is wrong with it?" error={ask.fields.reason}>
          {(control) => <textarea {...control} className="input" required minLength={5} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </Field>
        {ask.error && !ask.fields.reason && <Notice tone="error">{ask.error}</Notice>}
        <Button hold type="submit" variant="primary" busy={ask.busy} disabled={reason.trim().length < 5 || !items.length} className="justify-self-start">Ask to return it</Button>
      </form>
    </Dialog>
  );
}

/** A real sequence, so it is drawn as one. */
function Progress({ order }) {
  const steps = Object.keys(TRAIL);
  const at = order.status === 'Returned' ? steps.length - 1 : order.status === 'Placed' && order.acceptedAt ? 1 : steps.indexOf(order.status);
  return (
    <ol className="grid gap-0">
      {steps.map((step, i) => {
        const done = i <= at;
        const when = step === 'Accepted' ? order.acceptedAt : order.statusHistory.find((entry) => entry.status === step)?.at;
        return (
          <li key={step} className="grid grid-cols-[2rem_1fr] gap-3" aria-current={i === at ? 'step' : undefined}>
            <span className="grid justify-items-center">
              <span className={`grid size-8 place-items-center rounded-[9px] border ${done ? 'border-leaf bg-leaf text-paper' : 'bg-paper'}`}>{done && <Check size={18} strokeWidth={3} aria-hidden="true" />}</span>
              {i < steps.length - 1 && <span className={`h-7 w-[3px] ${i < at ? 'bg-leaf' : 'bg-line'}`} />}
            </span>
            <span className="pt-1"><span className={done ? 'font-semibold' : 'text-soft'}>{TRAIL[step]}</span>{when && <span className="ml-2 text-soft">{dayAndTime(when)}</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderDetails() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useGo();
  const { data: order, error, setData, reload } = useApi(`/orders/${id}`);
  const moving = order?.status === 'Out for delivery';
  const live = LIVE.includes(order?.status);
  useInterval(reload, live ? 5000 : null);
  const [asking, setAsking] = useState(false);
  const [returning, setReturning] = useState(false);
  useTitle(`Order ${shortId(id)}`);
  const cancel = useAction(async () => {
    setData((await api.post(`/orders/${id}/cancel`)).data);
    setAsking(false);
    toast('Order cancelled');
  });

  const drop = useAction(async (index) => {
    setData((await api.post(`/orders/${id}/items/${index}/cancel`)).data);
    toast('Item cancelled');
  });
  const weekly = useAction(async () => {
    await api.post('/repeats', { order: id });
    toast.success('Set. It is ordered again a week from today, at that day\'s prices. Stop it on the grocery page.');
  });
  if (error && !order) return <div className="wrap py-10"><Empty title="We cannot show this order" action={<Button variant="primary" to="/orders">See your orders</Button>}>{error}</Empty></div>;
  if (!order) return <Loading />;

  const again = () => {
    order.orderItems.filter((line) => !line.gone).forEach((line) => useCartStore.getState().add({ _id: line.product, name: line.name, price: line.price, images: [line.image], serviceType: line.serviceType }, line.qty, line.choice));
    navigate('/cart');
  };

  return (
    <div className="wrap max-w-5xl py-8">
      {state?.placed && order.status === 'Placed' ? (
        <section className="mb-6">
          <div><h1 className="text-5xl">Your order is in</h1><p className="mt-2 text-lg">{order.payment ? 'It is paid.' : `Keep ${inr(order.totalPrice)} ready in cash.`} You can cancel until it goes out for delivery.</p></div>
        </section>
      ) : (
        <PageHead title={<>Order <span className="font-sans font-semibold">{shortId(order._id)}</span></>}>Placed on {day(order.createdAt)}</PageHead>
      )}
      {live && <Now order={order} />}
      {STEPS.includes(order.status) && (
        <div className="no-print stage mb-6 overflow-hidden rounded-[22px]">
          <Scene scene="route" id={`${order.status}|${order.orderItems[0].serviceType}`} className="h-56 sm:h-72" />
          <p className="sr-only">The van is {['at the shop', 'being loaded', 'on the road', 'at your door'][STEPS.indexOf(order.status)]}.</p>
        </div>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[1fr_20rem]">
        <div className="arrives grid gap-6">
          {live && (order.driverAt || order.from || order.shippingAddress.at) && <LiveMap goal={moving ? order.shippingAddress.at : order.from} coming={moving ? undefined : `${order.bringer?.name} is going to collect it`} from={order.from} to={order.shippingAddress.at && { ...order.shippingAddress.at, address: order.shippingAddress.address }} car={order.driverAt} who={order.bringer?.name || 'Your driver'} waiting="Your order has left. The driver appears here once they share where they are." />}
          <section className="block-card p-5">
            <h2 className="mb-4 text-2xl">Progress</h2>
            {order.status === 'Cancelled' ? <div className="grid gap-1"><Status value="Cancelled" /><p className="text-soft">{order.payment ? 'Your money is on its way back. Banks take up to 7 days.' : 'Nothing will be delivered or charged.'}</p></div> : <Progress order={order} />}
            {order.slot && !['Delivered', 'Returned', 'Cancelled'].includes(order.status) && <p className="mt-3 font-semibold">Coming {slotText(order.slot).replace(/^T/, 't')}</p>}
            {!order.slot && order.eta && ['Placed', 'Packed', 'Out for delivery'].includes(order.status) && <p className="mt-3 font-semibold">Arrives {arrival(order.eta)}</p>}
            {order.pointsEarned > 0 && order.status === 'Delivered' && <p className="mt-3">You earned {order.pointsEarned} town points.</p>}
            {order.giftPrice > 0 && <p className="mt-3"><span className="text-soft">Gift card:</span> {order.gift?.message || 'No message'}</p>}
            {order.note && <p className="mt-3"><span className="text-soft">Your note:</span> {order.note}</p>}
            {order.returnRequest && <Notice className="mt-4">{RETURN_WORDS[order.returnRequest.status]}</Notice>}
          </section>
          <section className="block-card px-5">
            <h2 className="border-b py-4 text-2xl">Items</h2>
            <ul>
              {order.orderItems.map((line, index) => (
                <li key={line.product + line.choice} className="flex items-center gap-4 border-b py-3.5 last:border-0">
                  <Photo src={photoAt(line.image, 160)} className="size-16 flex-none rounded-[10px]" />
                  <div className="min-w-0 flex-1"><Link to={`/product/${line.product}`} className="font-semibold hover:underline">{line.name}</Link><p className="tabular-nums text-soft">{line.choice && `${line.choice}, `}{line.qty} × {inr(line.price)}</p>{line.gone ? <p className="font-semibold text-brick">{line.gone === 'returned' ? 'Returned' : 'Cancelled'}</p> : order.status === 'Placed' && order.orderItems.length > 1 && <button type="button" className="link no-print" disabled={drop.busy} onClick={() => drop.run(index)}>Cancel this item<span className="sr-only">, {line.name}</span></button>}</div>
                  <p className={`text-lg tabular-nums ${line.gone ? 'text-soft line-through' : 'font-semibold'}`}>{inr(line.qty * line.price)}</p>
                </li>
              ))}
            </ul>
            {drop.error && <Notice tone="error" className="my-4">{drop.error}</Notice>}
          </section>
        </div>
        <aside className="arrives grid gap-6">
          {order.bringer && order.status !== 'Delivered' && <p className="block-card p-5"><strong>{order.bringer.name}</strong> brings this order.{order.bringer.phone && <> Call <a className="link" href={`tel:${order.bringer.phone}`}>{order.bringer.phone}</a>.</>}</p>}
          {order.pin && ['Placed', 'Packed', 'Out for delivery'].includes(order.status) && <section className="block-card p-5"><h2 className="text-xl">Your delivery PIN</h2><p className="my-1 text-4xl font-semibold tracking-[0.18em] tabular-nums">{order.pin}</p><p className="text-soft">Tell it to the driver only when you have your order in your hands.</p></section>}
          <section className="block-card p-5">
            <Total rows={[['Items', order.itemsPrice], order.discount > 0 && ['Offer', `−${inr(order.discount)}`], ['Tax', order.taxPrice], ['Delivery', order.shippingPrice || 'Free'], order.tipPrice > 0 && ['Tip', order.tipPrice], order.giftPrice > 0 && ['Gift wrap', order.giftPrice], order.pointsUsed > 0 && ['Town points', `−${inr(order.pointsUsed)}`]]} total={order.totalPrice} />
            {order.refunded > 0 && <p className="mt-3 font-semibold">{inr(order.refunded)} given back</p>}
            <p className="mt-3 text-soft">{order.isPaid ? `Paid ${order.payment ? 'online' : 'in cash'} on ${day(order.paidAt)}` : order.status === 'Returned' ? 'Money returned' : order.status === 'Cancelled' ? 'Not charged' : 'Pay in cash on delivery'}</p>
          </section>
          <section className="block-card p-5">
            <h2 className="mb-1 text-xl">Going to</h2>
            <p className="[overflow-wrap:anywhere]">{order.shippingAddress.address}<br />{order.shippingAddress.city} {order.shippingAddress.postalCode}</p>
          </section>
          <div className="no-print flex flex-wrap gap-3">
            <Button onClick={again}>Order again</Button>
            {order.status !== 'Cancelled' && order.orderItems.some((line) => line.serviceType === 'Grocery' && !line.gone) && <Button busy={weekly.busy} onClick={weekly.run}>Repeat groceries every week</Button>}
            {weekly.error && <Notice tone="error">{weekly.error}</Notice>}
            <Button onClick={() => window.print()}>Print receipt</Button>
            <Button to={`/help?order=${order._id}`}>Get help</Button>
            {canReturn(order) && <Button onClick={() => setReturning(true)}>Return something</Button>}
            {['Placed', 'Packed'].includes(order.status) && <Button onClick={() => setAsking(true)}>Cancel order</Button>}
          </div>
        </aside>
      </div>
      {returning && <AskReturn order={order} onClose={() => setReturning(false)} onDone={setData} />}
      {asking && (
        <Dialog title="Cancel this order?" onClose={() => setAsking(false)}>
          <p>{order.payment ? 'All items go back on the shelf and your money is sent back.' : 'All items go back on the shelf and you pay nothing.'}</p>
          {cancel.error && <Notice tone="error" className="mt-3">{cancel.error}</Notice>}
          <div className="mt-5 flex flex-wrap gap-3"><Button hold variant="danger" busy={cancel.busy} onClick={cancel.run}>Cancel order</Button><Button onClick={() => setAsking(false)}>Keep it</Button></div>
        </Dialog>
      )}
    </div>
  );
}
