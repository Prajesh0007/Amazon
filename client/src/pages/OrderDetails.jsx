import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Link, useGo } from '../components/Link';
import { Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Button, Dialog, Empty, Loading, Notice, PageHead, Photo, Status, Total } from '../components/ui';
import { day, dayAndTime, inr, photoAt, shortId } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useCartStore from '../store/useCartStore';
import Scene from '../three/Scene';

const STEPS = ['Placed', 'Packed', 'Out for delivery', 'Delivered'];

/** A real sequence, so it is drawn as one. */
function Progress({ order }) {
  const at = STEPS.indexOf(order.status);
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
  useTitle(`Order ${shortId(id)}`);
  const cancel = useAction(async () => {
    setData((await api.post(`/orders/${id}/cancel`)).data);
    setAsking(false);
    toast('Order cancelled');
  });

  if (error) return <div className="wrap py-10"><Empty title="We cannot show this order" action={<Button variant="primary" to="/orders">See your orders</Button>}>{error}</Empty></div>;
  if (!order) return <Loading />;

  const again = () => {
    order.orderItems.forEach((line) => useCartStore.getState().add({ _id: line.product, name: line.name, price: line.price, images: [line.image], serviceType: line.serviceType }, line.qty));
    navigate('/cart');
  };

  return (
    <div className="wrap max-w-5xl py-8">
      {state?.placed && order.status === 'Placed' ? (
        <section className="mb-8 grid items-center stage overflow-hidden rounded-[22px] sm:grid-cols-[1fr_20rem]">
          <div className="p-6 sm:p-8"><h1 className="text-4xl">Your order is in</h1><p className="mt-2 text-lg">Keep {inr(order.totalPrice)} ready in cash. You can cancel until it goes out for delivery.</p></div>
          <Scene scene="parcel" className="h-56" />
        </section>
      ) : (
        <PageHead title={`Order ${shortId(order._id)}`} scene={{ 'Out for delivery': { scene: 'vehicle', id: 'Van' }, Delivered: { scene: 'door' } }[order.status] || { scene: 'parcel' }}>Placed on {day(order.createdAt)}</PageHead>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[1fr_20rem]">
        <div className="arrives grid gap-6">
          <section className="block-card p-5">
            <h2 className="mb-4 text-2xl">Progress</h2>
            {order.status === 'Cancelled' ? <div className="grid gap-1"><Status value="Cancelled" /><p className="text-soft">Nothing will be delivered or charged.</p></div> : <Progress order={order} />}
          </section>
          <section className="block-card px-5">
            <h2 className="border-b py-4 text-2xl">Items</h2>
            <ul>
              {order.orderItems.map((line) => (
                <li key={line.product} className="flex items-center gap-4 border-b py-3.5 last:border-0">
                  <Photo src={photoAt(line.image, 160)} className="size-16 flex-none rounded-[10px]" />
                  <div className="min-w-0 flex-1"><Link to={`/product/${line.product}`} className="font-semibold hover:underline">{line.name}</Link><p className="tabular-nums text-soft">{line.qty} × {inr(line.price)}</p></div>
                  <p className="font-semibold text-lg tabular-nums">{inr(line.qty * line.price)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className="arrives grid gap-6">
          <section className="block-card p-5">
            <Total rows={[['Items', order.itemsPrice], ['Tax, 18%', order.taxPrice], ['Delivery', order.shippingPrice || 'Free'], order.tipPrice > 0 && ['Tip', order.tipPrice]]} total={order.totalPrice} />
            <p className="mt-3 text-soft">{order.isPaid ? `Paid in cash on ${day(order.paidAt)}` : order.status === 'Cancelled' ? 'Not charged' : 'Pay in cash on delivery'}</p>
          </section>
          <section className="block-card p-5">
            <h2 className="mb-1 text-xl">Going to</h2>
            <p className="[overflow-wrap:anywhere]">{order.shippingAddress.address}<br />{order.shippingAddress.city} {order.shippingAddress.postalCode}</p>
          </section>
          <div className="flex flex-wrap gap-3">
            <Button onClick={again}>Order again</Button>
            {['Placed', 'Packed'].includes(order.status) && <Button onClick={() => setAsking(true)}>Cancel order</Button>}
          </div>
        </aside>
      </div>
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
