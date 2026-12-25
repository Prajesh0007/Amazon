import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { partsOf } from '../lib/services';
import { useGo } from '../components/Link';
import api, { messageFrom } from '../api/apiClient';
import AddressFields from '../components/AddressFields';
import PayPicker from '../components/PayPicker';
import Rush from '../components/Rush';
import { payOnline } from '../lib/pay';
import useAppStore from '../store/useAppStore';
import { Button, Empty, Field, Notice, PageHead, Photo, Skeleton, Total } from '../components/ui';
import { Link } from '../components/Link';
import { arrival, inr, photoAt, slotText } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import useCartStore, { toLines } from '../store/useCartStore';

const TIPS = [0, 20, 50, 100];

/** Asks the server what this costs. The total on screen is the total that will be charged. */
function useQuote(items, tip, code, gift, usePoints, slot) {
  const key = items.length ? JSON.stringify({ items: toLines(items), tip, code: code || undefined, gift, usePoints, slot: slot || undefined }) : '';
  const [state, setState] = useState({ key: '', data: null, error: null, product: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    api
      .post('/orders/quote', JSON.parse(key), { signal: controller.signal })
      .then(({ data }) => setState({ key, data, error: null, product: null }))
      .catch((error) => !controller.signal.aborted && setState({ key, data: null, error: messageFrom(error), product: error.response?.data?.details }));
    return () => controller.abort();
  }, [key, round]);
  return { ...state, fresh: state.key === key, reload: () => setRound((n) => n + 1) };
}

export default function Checkout() {
  useTitle('Checkout');
  const navigate = useGo();
  const user = useAuthStore((state) => state.user);
  const cart = useCartStore((state) => state.items);
  const [params] = useSearchParams();
  const parts = partsOf(cart);
  const { name: partName, items } = parts.find((part) => part.id === params.get('part')) || parts[0] || { items: cart };
  const [phone, setPhone] = useState(user.phone || '');
  const [address, setAddress] = useState(user.address || { address: '', city: '', postalCode: '' });
  const [remember, setRemember] = useState(!user.address);
  const [slot, setSlot] = useState('');
  const [tip, setTip] = useState(0);
  const [placed, setPlaced] = useState(false); // The cart is emptied while the page is still turning.
  // One key per checkout. Pressing the button twice, or retrying after a lost connection, cannot order twice.
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID());
  const online = useAppStore((state) => Boolean(state.health?.payments));
  const [chosen, setPay] = useState(null);
  const pay = chosen || (online ? 'upi' : 'cash');
  const { code, setCode } = useCartStore();
  const [typed, setTyped] = useState(code);
  const apply = () => setCode(typed.trim().toUpperCase());
  const [note, setNote] = useState('');
  const slots = useApi('/orders/slots');
  const [gift, setGift] = useState(null); // The message, or null when it is not a gift.
  const [usePoints, setUsePoints] = useState(false);
  const quote = useQuote(items, tip, code, gift !== null, usePoints, slot);
  const hasFood = items.some(({ product }) => product.serviceType === 'Food');
  const book = [user.address && { ...user.address, label: 'Usual' }, ...(user.addresses || [])].filter(Boolean);

  const place = useAction(async () => {
    const shippingAddress = { address: address.address, city: address.city, postalCode: address.postalCode, at: address.at };
    const body = { items: toLines(items), tip, code: quote.data.discount ? code : undefined, slot: slot || undefined, note: note.trim() || undefined, gift: gift === null ? undefined : { message: gift }, usePoints, shippingAddress, phone, paymentMethod: 'Cash on delivery', expectedTotal: quote.data.totalPrice, idempotencyKey };
    const data = await (pay === 'cash' ? api.post('/orders', body).then((answer) => answer.data) : payOnline(body, pay)).catch((error) => {
      quote.reload(); // If a price changed, show the new total next to the message.
      slots.reload();
      if (pay !== 'cash') setKey(crypto.randomUUID()); // A payment that was sent back is over. The next try is a new order.
      throw error;
    });
    if (!data) return; // They closed the payment window. Nothing was charged.
    if (remember) await useAuthStore.getState().updateProfile({ address: shippingAddress, phone }).catch(() => {});
    setPlaced(true);
    await navigate(`/orders/${data._id}`, { replace: true, state: { placed: true } });
    useCartStore.getState().ordered(items);
  });

  if (!items.length && !place.busy && !placed) return <div className="wrap py-10"><Empty title="There is nothing to check out" action={<Button variant="primary" to="/">Go to the town</Button>}>Your cart is empty.</Empty></div>;

  return (
    <div className="wrap py-8">
      <PageHead title="Checkout" scene={{ scene: 'vehicle', id: 'Van' }}>{parts.length > 1 ? `This is for ${partName.toLowerCase()}. The rest of your cart stays for its own checkout.` : 'Check the address and we will send it out.'}</PageHead>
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
            {book.length > 1 && <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Your addresses">{book.map((entry) => <button key={entry._id || 'usual'} type="button" className="chip" aria-pressed={entry.address === address.address && entry.postalCode === address.postalCode} onClick={() => setAddress({ address: entry.address, city: entry.city, postalCode: entry.postalCode, at: entry.at })}>{entry.label}</button>)}</div>}
            <AddressFields value={address} onChange={setAddress} errors={place.fields} prefix="shippingAddress." />
            <Field className="mt-4 max-w-xs" label="Mobile number" hint="So the driver can call" type="tel" autoComplete="tel" inputMode="tel" required value={phone} error={place.fields.phone} onChange={(event) => setPhone(event.target.value)} />
            <label className="mt-4 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--teal)]" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Save this address and number for next time</label>
          </section>
          <section className="block-card grid gap-4 p-5 sm:p-6">
            <h2 className="text-2xl">{hasFood ? 'Anything to add?' : 'When should it come?'}</h2>
            {hasFood && <p className="text-soft">Food is cooked when you order it and comes straight to you.</p>}
            {!hasFood && <Field label="Delivery time">
              {(control) => <select {...control} className="input" value={slot} onChange={(event) => setSlot(event.target.value)}><option value="">As soon as possible</option>{slots.data?.map(({ start, left }) => <option key={start} value={start} disabled={!left}>{slotText(start)}{left ? left < 6 ? `, ${left} left` : '' : ', full'}</option>)}</select>}
            </Field>}
            <Field label={hasFood ? 'Note for the kitchen or the driver (optional)' : 'Note for the driver (optional)'} maxLength={200} placeholder={hasFood ? 'Less spicy, please' : 'Leave it with the guard'} value={note} onChange={(event) => setNote(event.target.value)} />
          </section>
          <section className="block-card p-5 sm:p-6">
            <h2 className="mb-1 text-2xl">Tip your delivery partner</h2>
            <p className="mb-3 text-soft">All of it goes to them.</p>
            <div className="flex flex-wrap gap-2">{TIPS.map((value) => <button key={value} type="button" className="chip" aria-pressed={tip === value} onClick={() => setTip(value)}>{value ? inr(value) : 'No tip'}</button>)}</div>
          </section>
          <section className="block-card grid gap-3 p-5 sm:p-6">
            <h2 className="text-2xl">Is it a gift?</h2>
            <label className="flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={gift !== null} onChange={(event) => setGift(event.target.checked ? '' : null)} /> Wrap it for ₹40 and leave the prices out</label>
            {gift !== null && <Field label="Message on the card (optional)" maxLength={150} placeholder="Happy birthday, Aai" value={gift} onChange={(event) => setGift(event.target.value)} />}
          </section>
          <PayPicker value={pay} onChange={setPay} online={online} />
        </div>

        <aside className="block-card grid gap-4 p-5 lg:sticky lg:top-24">
          <h2 className="text-2xl">Your order</h2>
          <ul className="grid max-h-72 gap-3 overflow-y-auto">
            {items.map(({ product, qty, choice = '' }) => (
              <li key={product._id + choice} className="flex items-center gap-3">
                <Photo src={photoAt(product.images?.[0], 120)} className="size-12 flex-none rounded-[8px]" />
                <span className="min-w-0 flex-1"><span className="block truncate">{product.name}</span><span className="text-soft">{choice && `${choice}, `}{qty} × {inr(quote.data?.lines.find((line) => line.product === product._id && line.choice === choice)?.price ?? product.price)}</span></span>
              </li>
            ))}
          </ul>
          <div className="flex items-end gap-2">
            <Field className="min-w-0 flex-1" label="Offer code" maxLength={20} autoComplete="off" value={typed} onChange={(event) => { setTyped(event.target.value); if (!event.target.value) setCode(''); }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); apply(); } }} />
            <Button disabled={!typed.trim()} onClick={apply}>Apply</Button>
          </div>
          {code && quote.fresh && quote.data?.offerProblem && <Notice>{quote.data.offerProblem}</Notice>}
          {quote.data?.points > 0 && <label className="flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={usePoints} onChange={(event) => setUsePoints(event.target.checked)} /> Use my {quote.data.points} town points</label>}
          {quote.data ? (
            <div className={quote.fresh ? '' : 'opacity-50'}>
              <Total rows={[['Items', quote.data.itemsPrice], quote.data.discount > 0 && [`Offer ${code}`, `−${inr(quote.data.discount)}`], ['Tax', quote.data.taxPrice], ['Delivery', quote.data.shippingPrice || 'Free'], quote.data.tipPrice > 0 && ['Tip', quote.data.tipPrice], quote.data.giftPrice > 0 && ['Gift wrap', quote.data.giftPrice], quote.data.pointsUsed > 0 && ['Town points', `−${inr(quote.data.pointsUsed)}`]]} total={quote.data.totalPrice} />
            </div>
          ) : quote.error ? (
            <Notice tone="error">
              <p>{quote.error}</p>
              {quote.product && <Button small className="mt-2" onClick={() => useCartStore.getState().remove(quote.product.product, quote.product.choice)}>Remove it</Button>}
            </Notice>
          ) : (
            <Skeleton className="h-36" />
          )}
          <Rush rush={quote.data?.lines.find((line) => line.rush)?.rush} />
          {quote.data && !slot && <p className="font-semibold">Arrives {arrival(quote.data.eta)}</p>}
          {quote.data?.closed && <Notice tone="error">{quote.data.closed}</Notice>}
          {quote.data?.prescriptionMissing && <Notice tone="error"><p>{quote.data.prescriptionMissing} needs a prescription that covers this many packs. <Link to="/health-hub" className="link">Add yours on the health page</Link>.</p></Notice>}
          {place.error && <Notice tone="error">{place.error}</Notice>}
          <Button hold type="submit" variant="primary" busy={place.busy} disabled={!quote.data || !quote.fresh || Boolean(quote.data.prescriptionMissing || quote.data.closed)}>{quote.data ? pay === 'cash' ? `Hold to order, pay ${inr(quote.data.totalPrice)} at the door` : `Hold to pay ${inr(quote.data.totalPrice)}` : 'Place order'}</Button>
        </aside>
      </form>
    </div>
  );
}
