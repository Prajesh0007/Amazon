import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Link, useGo } from '../components/Link';
import { Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Photo, Status, Total } from '../components/ui';
import { arrival, day, dayAndTime, inr, photoAt, shortId, slotText } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useCartStore from '../store/useCartStore';
import Scene from '../three/Scene';

const STEPS = ['Placed', 'Packed', 'Out for delivery', 'Delivered'];

const RETURN_DAYS = 7;
const canReturn = (order) => order.status === 'Delivered' && !order.returnRequest && order.orderItems.every((line) => line.serviceType === 'Shopping') && Date.now() - Date.parse(order.deliveredAt) < RETURN_DAYS * 86_400_000;
const RETURN_WORDS = { asked: 'You asked to return this. The seller will answer soon.', accepted: 'Your return was accepted and your money is on its way back.', declined: 'The seller did not accept this return.' };

function AskReturn({ id, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const ask = useAction(async () => {
    onDone((await api.post(`/orders/${id}/return`, { reason })).data);
    toast('Return requested');
    onClose();
  });
  return (
    <Dialog title="Return this order" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); ask.run(); }}>
        <Field label="What is wrong with it?" error={ask.fields.reason}>
          {(control) => <textarea {...control} className="input" required minLength={5} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </Field>
        {ask.error && !ask.fields.reason && <Notice tone="error">{ask.error}</Notice>}
        <Button type="submit" variant="primary" busy={ask.busy} disabled={reason.trim().length < 5} className="justify-self-start">Ask to return it</Button>
      </form>
    </Dialog>
  );
}

/** A real sequence, so it is drawn as one. */
function Progress({ order }) {
  const at = order.status === 'Returned' ? STEPS.length - 1 : STEPS.indexOf(order.status);
  return (
    <ol className="grid gap-0">
      {STEPS.map((step, i) => {
        const done = i <= at;
        const when = order.statusHistory.find((entry) => entry.status === step)?.at;
        return (
          <li key={step} className="grid grid-cols-[2rem_1fr] gap-3" aria-current={i === at ? 'step' : undefined}>
            <span className="grid justify-items-center">
              <span className={`grid size-8 place-items-center rounded-[9px] border ${done ? 'border-leaf bg-leaf text-paper' : 'bg-paper'}`}>{done && <Check size={18} strokeWidth={3} aria-hidden="true" />}</span>
              {i < STEPS.length - 1 && <span className={`h-7 w-[3px] ${i < at ? 'bg-leaf' : 'bg-line'}`} />}
            </span>
            <span className="pt-1"><span className={done ? 'font-semibold' : 'text-soft'}>{step}</span>{when && <span className="ml-2 text-soft">{dayAndTime(when)}</span>}</span>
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
  const { data: order, error, setData } = useApi(`/orders/${id}`);
  const [asking, setAsking] = useState(false);
  const [returning, setReturning] = useState(false);
  useTitle(`Order ${shortId(id)}`);
  const cancel = useAction(async () => {
    setData((await api.post(`/orders/${id}/cancel`)).data);
    setAsking(false);
    toast('Order cancelled');
  });

  const weekly = useAction(async () => {
    await api.post('/repeats', { order: id });
    toast.success('Set. It is ordered again a week from today, at that day\'s prices. Stop it on the grocery page.');
  });
  if (error) return <div className="wrap py-10"><Empty title="We cannot show this order" action={<Button variant="primary" to="/orders">See your orders</Button>}>{error}</Empty></div>;
  if (!order) return <Loading />;

  const again = () => {
    order.orderItems.forEach((line) => useCartStore.getState().add({ _id: line.product, name: line.name, price: line.price, images: [line.image], serviceType: line.serviceType }, line.qty, line.choice));
    navigate('/cart');
  };

  return (
    <div className="wrap max-w-5xl py-8">
      {state?.placed && order.status === 'Placed' ? (
        <section className="mb-6">
          <div><h1 className="text-5xl">Your order is in</h1><p className="mt-2 text-lg">Keep {inr(order.totalPrice)} ready in cash. You can cancel until it goes out for delivery.</p></div>
        </section>
      ) : (
        <PageHead title={<>Order <span className="font-sans font-semibold">{shortId(order._id)}</span></>}>Placed on {day(order.createdAt)}</PageHead>
      )}
      {STEPS.includes(order.status) && (
        <div className="no-print stage mb-6 overflow-hidden rounded-[22px]">
          <Scene scene="route" id={order.status} className="h-56 sm:h-72" />
          <p className="sr-only">The van is {['at the shop', 'being loaded', 'on the road', 'at your door'][STEPS.indexOf(order.status)]}.</p>
        </div>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[1fr_20rem]">
        <div className="arrives grid gap-6">
          <section className="block-card p-5">
            <h2 className="mb-4 text-2xl">Progress</h2>
            {order.status === 'Cancelled' ? <div className="grid gap-1"><Status value="Cancelled" /><p className="text-soft">Nothing will be delivered or charged.</p></div> : <Progress order={order} />}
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
              {order.orderItems.map((line) => (
                <li key={line.product + line.choice} className="flex items-center gap-4 border-b py-3.5 last:border-0">
                  <Photo src={photoAt(line.image, 160)} className="size-16 flex-none rounded-[10px]" />
                  <div className="min-w-0 flex-1"><Link to={`/product/${line.product}`} className="font-semibold hover:underline">{line.name}</Link><p className="tabular-nums text-soft">{line.choice && `${line.choice}, `}{line.qty} × {inr(line.price)}</p></div>
                  <p className="font-semibold text-lg tabular-nums">{inr(line.qty * line.price)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className="arrives grid gap-6">
          <section className="block-card p-5">
            <Total rows={[['Items', order.itemsPrice], order.discount > 0 && ['Offer', `−${inr(order.discount)}`], ['Tax, 18%', order.taxPrice], ['Delivery', order.shippingPrice || 'Free'], order.tipPrice > 0 && ['Tip', order.tipPrice], order.giftPrice > 0 && ['Gift wrap', order.giftPrice], order.pointsUsed > 0 && ['Town points', `−${inr(order.pointsUsed)}`]]} total={order.totalPrice} />
            <p className="mt-3 text-soft">{order.isPaid ? `Paid in cash on ${day(order.paidAt)}` : order.status === 'Returned' ? 'Money returned' : order.status === 'Cancelled' ? 'Not charged' : 'Pay in cash on delivery'}</p>
          </section>
          <section className="block-card p-5">
            <h2 className="mb-1 text-xl">Going to</h2>
            <p className="[overflow-wrap:anywhere]">{order.shippingAddress.address}<br />{order.shippingAddress.city} {order.shippingAddress.postalCode}</p>
          </section>
          <div className="no-print flex flex-wrap gap-3">
            <Button onClick={again}>Order again</Button>
            {order.status !== 'Cancelled' && order.orderItems.some((line) => line.serviceType === 'Grocery') && <Button busy={weekly.busy} onClick={weekly.run}>Repeat groceries every week</Button>}
            {weekly.error && <Notice tone="error">{weekly.error}</Notice>}
            <Button onClick={() => window.print()}>Print receipt</Button>
            <Button to={`/help?order=${order._id}`}>Get help</Button>
            {canReturn(order) && <Button onClick={() => setReturning(true)}>Return it</Button>}
            {['Placed', 'Packed'].includes(order.status) && <Button onClick={() => setAsking(true)}>Cancel order</Button>}
          </div>
        </aside>
      </div>
      {returning && <AskReturn id={id} onClose={() => setReturning(false)} onDone={setData} />}
      {asking && (
        <Dialog title="Cancel this order?" onClose={() => setAsking(false)}>
          <p>All items go back on the shelf and you pay nothing.</p>
          {cancel.error && <Notice tone="error" className="mt-3">{cancel.error}</Notice>}
          <div className="mt-5 flex flex-wrap gap-3"><Button variant="danger" busy={cancel.busy} onClick={cancel.run}>Cancel order</Button><Button onClick={() => setAsking(false)}>Keep it</Button></div>
        </Dialog>
      )}
    </div>
  );
}
