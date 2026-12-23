import { useEffect, useState } from 'react';
import { useGo } from '../components/Link';
import { Banknote } from 'lucide-react';
import api, { messageFrom } from '../api/apiClient';
import AddressFields from '../components/AddressFields';
import { Button, Empty, Notice, PageHead, Photo, Skeleton, Total } from '../components/ui';
import { inr, photoAt } from '../lib/format';
import { useAction, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import useCartStore from '../store/useCartStore';

const TIPS = [0, 20, 50, 100];

/** Asks the server what this costs. The total on screen is the total that will be charged. */
function useQuote(items, tip) {
  const key = items.length ? JSON.stringify({ items: items.map(({ product, qty }) => ({ product: product._id, qty })), tip }) : '';
  const [state, setState] = useState({ key: '', data: null, error: null, product: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    api
      .post('/orders/quote', JSON.parse(key), { signal: controller.signal })
      .then(({ data }) => setState({ key, data, error: null, product: null }))
      .catch((error) => !controller.signal.aborted && setState({ key, data: null, error: messageFrom(error), product: error.response?.data?.details?.product }));
    return () => controller.abort();
  }, [key, round]);
  return { ...state, fresh: state.key === key, reload: () => setRound((n) => n + 1) };
}

export default function Checkout() {
  useTitle('Checkout');
  const navigate = useGo();
  const user = useAuthStore((state) => state.user);
  const items = useCartStore((state) => state.items);
  const [address, setAddress] = useState(user.address || { address: '', city: '', postalCode: '' });
  const [remember, setRemember] = useState(!user.address);
  const [tip, setTip] = useState(0);
  const [placed, setPlaced] = useState(false); // The cart is emptied while the page is still turning.
  // One key per checkout. Pressing the button twice, or retrying after a lost connection, cannot order twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const quote = useQuote(items, tip);

  const place = useAction(async () => {
    const shippingAddress = { address: address.address, city: address.city, postalCode: address.postalCode };
    const { data } = await api.post('/orders', { items: items.map(({ product, qty }) => ({ product: product._id, qty })), tip, shippingAddress, paymentMethod: 'Cash on delivery', expectedTotal: quote.data.totalPrice, idempotencyKey }).catch((error) => {
      quote.reload(); // If a price changed, show the new total next to the message.
      throw error;
    });
    if (remember) await useAuthStore.getState().updateProfile({ address: shippingAddress }).catch(() => {});
    setPlaced(true);
    await navigate(`/orders/${data._id}`, { replace: true, state: { placed: true } });
    useCartStore.getState().clear();
  });

  if (!items.length && !place.busy && !placed) return <div className="wrap py-10"><Empty title="There is nothing to check out" action={<Button variant="primary" to="/">Go to the town</Button>}>Your cart is empty.</Empty></div>;

  return (
    <div className="wrap py-8">
      <PageHead title="Checkout" scene={{ scene: 'vehicle', id: 'Van' }}>Check the address and we will send it out.</PageHead>
      <form
        className="grid items-start gap-8 lg:grid-cols-[1fr_24rem]"
        onSubmit={(event) => {
          event.preventDefault();
          place.run();
        }}
      >
        <div className="arrives grid gap-6">
          <section className="block-card p-5 sm:p-6">
            <h2 className="mb-4 text-2xl">Where should it go?</h2>
            <AddressFields value={address} onChange={setAddress} errors={place.fields} prefix="shippingAddress." />
            <label className="mt-4 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--teal)]" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Save this address for next time</label>
          </section>
          <section className="block-card p-5 sm:p-6">
            <h2 className="mb-1 text-2xl">Tip your delivery partner</h2>
            <p className="mb-3 text-soft">All of it goes to them.</p>
            <div className="flex flex-wrap gap-2">{TIPS.map((value) => <button key={value} type="button" className="chip" aria-pressed={tip === value} onClick={() => setTip(value)}>{value ? inr(value) : 'No tip'}</button>)}</div>
          </section>
          <section className="block-card flex items-start gap-4 p-5 sm:p-6">
            <Banknote size={30} className="mt-0.5 flex-none text-leaf" aria-hidden="true" />
            <div><h2 className="text-2xl">Pay in cash</h2><p className="text-soft">Hand over the money when your order arrives. Online payment is not available yet.</p></div>
          </section>
        </div>

        <aside className="block-card grid gap-4 p-5 lg:sticky lg:top-24">
          <h2 className="text-2xl">Your order</h2>
          <ul className="grid max-h-72 gap-3 overflow-y-auto">
            {items.map(({ product, qty }) => (
              <li key={product._id} className="flex items-center gap-3">
                <Photo src={photoAt(product.images?.[0], 120)} className="size-12 flex-none rounded-[8px]" />
                <span className="min-w-0 flex-1"><span className="block truncate">{product.name}</span><span className="text-soft">{qty} × {inr(quote.data?.lines.find((line) => line.product === product._id)?.price ?? product.price)}</span></span>
              </li>
            ))}
          </ul>
          {quote.data ? (
            <div className={quote.fresh ? '' : 'opacity-50'}>
              <Total rows={[['Items', quote.data.itemsPrice], ['Tax, 18%', quote.data.taxPrice], ['Delivery', quote.data.shippingPrice || 'Free'], quote.data.tipPrice > 0 && ['Tip', quote.data.tipPrice]]} total={quote.data.totalPrice} />
            </div>
          ) : quote.error ? (
            <Notice tone="error">
              <p>{quote.error}</p>
              {quote.product && <Button small className="mt-2" onClick={() => useCartStore.getState().remove(quote.product)}>Remove it</Button>}
            </Notice>
          ) : (
            <Skeleton className="h-36" />
          )}
          {place.error && <Notice tone="error">{place.error}</Notice>}
          <Button type="submit" variant="primary" busy={place.busy} disabled={!quote.data || !quote.fresh}>Place order</Button>
        </aside>
      </form>
    </div>
  );
}
