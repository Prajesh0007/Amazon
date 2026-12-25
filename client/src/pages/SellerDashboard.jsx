import { useState } from 'react';
import KitchenBoard from '../components/KitchenBoard';
import RestaurantDesk from '../components/RestaurantDesk';
import ShareWhere from '../components/ShareWhere';
import StayChat from '../components/StayChat';
import StayMap from '../components/StayMap';
import { Link } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { DailySales, Figures } from '../components/charts';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Photo, Status, Tabs } from '../components/ui';
import { clock, day, inr, photoAt, shortId, slotText } from '../lib/format';
import BlockNights from '../components/BlockNights';
import PhotoPicker from '../components/PhotoPicker';
import Statement from '../components/Statement';
import { combine } from '../lib/price';
import { downloadCsv } from '../lib/csv';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';
import { serviceById } from '../lib/services';
import useAppStore from '../store/useAppStore';

const CATEGORIES = {
  Stay: ['Rooms', 'Villas', 'Cabins', 'Suites', 'Houseboats', 'Resorts'],
  Shopping: ['Electronics', 'Computing', 'Smart Home', 'Fashion', 'Sports'],
  Food: ['Burger', 'Pizza', 'Sushi', 'Indian', 'Italian', 'Mexican', 'Salads', 'Drinks', 'Desserts'],
  Grocery: ['Fruits', 'Vegetables', 'Dairy', 'Bakery', 'Snacks', 'Staples', 'Drinks'],
};
const NEW = { name: '', serviceType: 'Shopping', category: 'Electronics', price: '', stock: '', brand: '', timeToDeliver: '', isVeg: true, description: '', images: [], choices: '', place: '', maxGuests: '', amenities: '', hasAC: false, cancelDays: 1, rules: '', checkInHour: 14, directions: '', kcal: '', protein: '' };
const ALLERGENS = ['Milk', 'Gluten', 'Nuts', 'Eggs', 'Fish', 'Shellfish', 'Soy', 'Sesame', 'Mustard'];
/** "Size: Medium, Large +160" on each line, and back. */
const writeChoices = (choices = []) => choices.map(({ name, values, add }) => `${name}: ${values.map((value, i) => (add?.[i] ? `${value} +${add[i]}` : value)).join(', ')}`).join('\n');
const readChoices = (text) => text.split('\n').filter((row) => row.trim()).map((row) => {
  const [name, values = ''] = row.split(':');
  const parts = values.split(',').map((value) => value.trim()).filter(Boolean).map((value) => value.match(/^(.*?)(?:\s*\+\s*₹?(\d+))?$/));
  return { name: name.trim(), values: parts.map(([, value]) => value), add: parts.map(([, , more]) => Number(more || 0)) };
});
const BUTTONS = { Packed: 'Mark as packed', 'Out for delivery': 'Send out', Delivered: 'Mark as delivered' };

function ListingForm({ product, start, onClose, onSaved }) {
  const [form, setForm] = useState(product ? { ...NEW, ...product, price: String(product.price), stock: String(product.stock), choices: writeChoices(product.choices), amenities: (product.amenities || []).join(', ') } : { ...NEW, ...start });
  const isStay = form.serviceType === 'Stay';
  // Stock of each combination, by its name, or null when they share one count.
  const [apart, setApart] = useState(product?.variants ? Object.fromEntries(product.variants.map((v) => [v.choice, String(v.stock)])) : null);
  const rows = !isStay && form.choices.trim() ? combine(readChoices(form.choices)) : [];
  const counted = apart && rows.length > 0 && rows.length <= 40;
  const canWrite = useAppStore((state) => state.health?.aiWriting);
  const bind = (name) => ({ value: form[name] ?? '', onChange: (event) => setForm({ ...form, [name]: event.target.value }), error: save.fields[name] });
  const save = useAction(async () => {
    const body = {
      name: form.name, serviceType: form.serviceType, category: form.category, price: Number(form.price), description: form.description,
      images: form.images, brand: form.brand || (product ? '' : undefined), timeToDeliver: form.timeToDeliver || (product ? '' : undefined), isVeg: form.serviceType === 'Food' ? form.isVeg : undefined, allergens: form.serviceType === 'Food' ? form.allergens : undefined, ...(form.serviceType === 'Food' && { kcal: form.kcal === '' ? undefined : form.kcal, protein: form.protein === '' ? undefined : form.protein }), choices: isStay ? undefined : readChoices(form.choices),
      ...(isStay && { place: form.place, maxGuests: Number(form.maxGuests), hasAC: form.hasAC, cancelDays: Number(form.cancelDays ?? 0), rules: form.rules, checkInHour: Number(form.checkInHour ?? 14), directions: form.directions, at: form.at, amenities: form.amenities.split(',').map((name) => name.trim()).filter(Boolean) }),
    };
    // Left out when unchanged, so saving a new description cannot bring back stock sold in the meantime.
    const variants = counted ? rows.map((choice) => ({ choice, stock: Number(apart[choice] || 0) })) : undefined;
    if (counted) Object.assign(body, { variants, stockWas: product?.stock });
    else if (!product || product.variants || Number(form.stock) !== product.stock) Object.assign(body, { stock: Number(form.stock), stockWas: product?.stock });
    if (product) await api.put(`/seller/products/${product._id}`, body);
    else await api.post('/seller/products', body);
    toast.success(product ? 'Listing saved' : 'Sent to be checked. It goes on sale once approved.');
    onSaved();
    onClose();
  });
  const write = useAction(async () => {
    const { data } = await api.post('/ai/generate-desc', { name: form.name, specs: [form.brand, form.category].filter(Boolean).join(', ') });
    setForm((old) => ({ ...old, description: data.description }));
  });
  const errorOf = (field) => Object.entries(save.fields).find(([name]) => name.startsWith(field))?.[1];

  return (
    <Dialog title={product ? 'Edit listing' : 'New listing'} onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          save.run();
        }}
      >
        <Field className="sm:col-span-2" label="Name" required minLength={3} maxLength={120} {...bind('name')} />
        <Field label="Shop">
          {(control) => <select {...control} className="input" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value, category: CATEGORIES[e.target.value][0] })}>{Object.keys(CATEGORIES).map((id) => <option key={id} value={id}>{serviceById(id).name}</option>)}</select>}
        </Field>
        <Field label="Category" error={save.fields.category}>
          {(control) => <select {...control} className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES[form.serviceType].map((name) => <option key={name}>{name}</option>)}</select>}
        </Field>
        <Field label={isStay ? 'Price a night in rupees' : 'Price in rupees'} type="number" required min="1" step="0.01" inputMode="decimal" {...bind('price')} />
        {!counted && <Field label={isStay ? 'Rooms like this' : 'Pieces in stock'} type="number" required min="0" step="1" inputMode="numeric" {...bind('stock')} />}
        <Field label="Brand (optional)" maxLength={60} {...bind('brand')} />
        {isStay ? (
          <>
            <Field label="Where it is" required minLength={2} maxLength={60} placeholder="Alibaug" {...bind('place')} />
            <Field label="Sleeps" type="number" required min="1" max="30" {...bind('maxGuests')} />
            <Field label="Free cancellation until">{(control) => <select {...control} className="input" value={form.cancelDays ?? 0} onChange={(e) => setForm({ ...form, cancelDays: e.target.value })}>{[[0, 'Check-in day'], [1, '1 day before'], [3, '3 days before'], [7, '7 days before'], [14, '14 days before']].map(([days, name]) => <option key={days} value={days}>{name}</option>)}</select>}</Field>
            <Field label="Check in from">{(control) => <select {...control} className="input" value={form.checkInHour ?? 14} onChange={(e) => setForm({ ...form, checkInHour: e.target.value })}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{clock(hour)}</option>)}</select>}</Field>
            <Field className="sm:col-span-2" label="House rules (optional)">{(control) => <textarea {...control} className="input" maxLength={600} placeholder="No loud music after 10 pm." value={form.rules || ''} onChange={(e) => setForm({ ...form, rules: e.target.value })} />}</Field>
            <Field className="sm:col-span-2" label="How to get there (optional)" hint="Only guests who have booked see this">{(control) => <textarea {...control} className="input" maxLength={600} value={form.directions || ''} onChange={(e) => setForm({ ...form, directions: e.target.value })} />}</Field>
            <div className="sm:col-span-2"><p className="mb-1.5 font-semibold">On the map (optional)</p><div className="block-card h-64 overflow-hidden"><StayMap stays={[{ name: form.name, price: Number(form.price) || 0, at: form.at }]} onPick={(at) => setForm({ ...form, at })} /></div><p className="mt-1 text-soft">Press roughly where it is. Guests see this before they book.</p></div>
            <Field label="What it has (optional)" placeholder="Wi-Fi, Garden, Kitchen" {...bind('amenities')} />
            <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={Boolean(form.hasAC)} onChange={(e) => setForm({ ...form, hasAC: e.target.checked })} /> Air conditioned</label>
          </>
        ) : <Field label="Delivery time (optional)" maxLength={40} placeholder="2 days" {...bind('timeToDeliver')} />}
        {form.serviceType === 'Food' && <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" className="size-5 accent-[var(--leaf)]" checked={form.isVeg} onChange={(e) => setForm({ ...form, isVeg: e.target.checked })} /> This dish is vegetarian</label>}
        {form.serviceType === 'Food' && <><Field label="Calories in one serving (optional)" type="number" min="0" max="5000" {...bind('kcal')} /><Field label="Grams of protein (optional)" type="number" min="0" max="300" {...bind('protein')} /></>}
        {form.serviceType === 'Food' && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 font-semibold">What can set off an allergy?</legend>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((name) => <button key={name} type="button" className="chip" aria-pressed={Boolean(form.allergens?.includes(name))} onClick={() => setForm({ ...form, allergens: form.allergens?.includes(name) ? form.allergens.filter((other) => other !== name) : [...(form.allergens || []), name] })}>{name}</button>)}
              <button type="button" className="chip" aria-pressed={form.allergens?.length === 0} onClick={() => setForm({ ...form, allergens: [] })}>None of these</button>
            </div>
          </fieldset>
        )}
        <Field className="sm:col-span-2" label="Description" error={save.fields.description || write.error}>
          {(control) => <textarea {...control} className="input" required minLength={10} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        {canWrite && <Button small className="justify-self-start sm:col-span-2" busy={write.busy} disabled={form.name.length < 3} onClick={write.run}>Write a draft for me</Button>}
        <PhotoPicker label="Photos" value={form.images} onChange={(images) => setForm((old) => ({ ...old, images }))} error={errorOf('images')} />
        {product && !product.review && <p className="text-soft sm:col-span-2">A new name, description, photo or category is checked again before the listing goes back on sale. Price and stock change at once.</p>}
        {!isStay && <Field className="sm:col-span-2" label="Sizes, colours or extras (optional)" hint="One kind per line, like Size: Medium, Large +160" error={errorOf('choices')}>
          {(control) => <textarea {...control} className="input" value={form.choices} onChange={(e) => setForm({ ...form, choices: e.target.value })} />}
        </Field>}
        {rows.length > 0 && rows.length <= 40 && <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={Boolean(apart)} onChange={(e) => setApart(e.target.checked ? {} : null)} /> Count the stock of each one apart</label>}
        {counted && <fieldset className="grid gap-2 sm:col-span-2"><legend className="mb-1.5 font-semibold">Pieces of each</legend>{rows.map((choice) => <label key={choice} className="flex items-center justify-between gap-3">{choice}<input type="number" className="input !w-24 flex-none" min="0" step="1" required inputMode="numeric" value={apart[choice] ?? ''} onChange={(e) => setApart({ ...apart, [choice]: e.target.value })} /></label>)}</fieldset>}
        {save.error && !Object.keys(save.fields).length && <Notice tone="error" className="sm:col-span-2">{save.error}</Notice>}
        <div className="flex flex-wrap gap-3 sm:col-span-2"><Button type="submit" variant="primary" busy={save.busy}>{product ? 'Save listing' : 'Send listing'}</Button><Button onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}

function RemoveListing({ product, onClose, onDone }) {
  const remove = useAction(async () => {
    await api.delete(`/seller/products/${product._id}`);
    toast('Listing removed');
    onDone();
    onClose();
  });
  return (
    <Dialog title={`Remove ${product.name}?`} onClose={onClose}>
      <p>Customers will no longer see it. Orders already placed are not affected.</p>
      {remove.error && <Notice tone="error" className="mt-3">{remove.error}</Notice>}
      <div className="mt-5 flex flex-wrap gap-3"><Button hold variant="danger" busy={remove.busy} onClick={remove.run}>Remove listing</Button><Button onClick={onClose}>Keep it</Button></div>
    </Dialog>
  );
}

function OrderCard({ order, onChange }) {
  const [pin, setPin] = useState('');
  const move = useAction(async (status) => {
    await api.patch(`/orders/${order._id}/status`, { status, pin: status === 'Delivered' ? pin : undefined });
    toast.success(`Order ${shortId(order._id)}: ${status.toLowerCase()}`);
    onChange();
  });
  const decide = useAction(async (accept) => {
    await api.patch(`/orders/${order._id}/return`, { accept });
    toast(accept ? 'Return accepted' : 'Return declined');
    onChange();
  });
  return (
    <li className="block-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl">Order {shortId(order._id)}</h3><Status value={order.status} /></div>
      <p className="text-soft">{day(order.createdAt)}</p>
      <ul className="my-3 grid gap-2">{order.items.map((line) => <li key={line.product + line.choice} className="flex items-center gap-3"><Photo src={photoAt(line.image, 100)} className="size-10 rounded-[8px]" /><span className="min-w-0 flex-1 truncate">{line.gone && <strong className="text-brick">{line.gone === 'returned' ? 'Returned: ' : 'Cancelled: '}</strong>}{line.name}{line.choice && `, ${line.choice}`}</span><span className="tabular-nums text-soft">{line.qty} × {inr(line.price)}</span></li>)}</ul>
      <p>Send to {[order.shipTo.address, order.shipTo.city, order.shipTo.postalCode].filter(Boolean).join(', ')}{order.phone && <>, <a className="link" href={`tel:${order.phone}`}>{order.phone}</a></>}</p>
      {order.slot && <p className="mt-1">Deliver {slotText(order.slot)}</p>}
      {order.gift !== undefined && <p className="mt-1 font-semibold">Gift: wrap it and leave the prices out.{order.gift && ` Card: “${order.gift}”`}</p>}
      {order.note && <p className="mt-1 font-semibold">“{order.note}”</p>}
      {order.returnRequest?.status === 'asked' && <Notice className="mt-3"><p>Return asked{order.returnRequest.items?.length > 0 && ` for ${order.returnRequest.items.map((index) => order.items[index]?.name).join(' and ')}`}: {order.returnRequest.reason}</p><div className="mt-2 flex gap-2"><Button small variant="primary" busy={decide.busy} onClick={() => decide.run(true)}>Accept return</Button><Button small busy={decide.busy} onClick={() => decide.run(false)}>Decline</Button></div></Notice>}
      {decide.error && <Notice tone="error" className="mt-3">{decide.error}</Notice>}
      {!order.canUpdate && <p className="mt-1 text-soft">This order also has items from other sellers, so the town office sends it out.</p>}
      {move.error && <Notice tone="error" className="mt-3">{move.error}</Notice>}
      {order.status === 'Out for delivery' && order.canUpdate && <ShareWhere path={`/orders/${order._id}/location`} who="the customer" />}
      {order.next.includes('Delivered') && <Field className="mt-3 max-w-40" label="Customer's PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-xl tabular-nums">{inr(order.itemsTotal)}</p>
        {order.next.map((status) => <Button key={status} small variant="primary" busy={move.busy} disabled={status === 'Delivered' && pin.length < 4} onClick={() => move.run(status)}>{BUTTONS[status]}</Button>)}
      </div>
    </li>
  );
}

function QuestionCard({ question, onChange }) {
  const [answer, setAnswer] = useState('');
  const send = useAction(async () => {
    await api.put(`/products/${question.product._id}/questions/${question._id}`, { answer });
    toast.success('Answer posted');
    onChange();
  });
  return (
    <li className="block-card p-5">
      <p className="text-soft">{question.product.name}</p>
      <h3 className="mb-3 text-xl">{question.question}</h3>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); send.run(); }}>
        <Field className="min-w-52 flex-1" label="Your answer" required minLength={2} maxLength={1000} value={answer} onChange={(event) => setAnswer(event.target.value)} error={send.error} />
        <Button type="submit" busy={send.busy}>Post answer</Button>
      </form>
    </li>
  );
}

export default function SellerDashboard() {
  useTitle('Business desk');
  const [picked, setTab] = useState(null);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [chatting, setChatting] = useState(null);
  const summary = useApi('/seller/summary');
  const products = useApi('/seller/products');
  const orders = useApi('/seller/orders');
  const questions = useApi('/seller/questions');
  const guests = useApi('/seller/bookings');
  const payouts = useApi('/seller/payouts');
  const restaurant = useApi('/seller/restaurant');
  const tab = picked || (restaurant.data ? 'kitchen' : 'listings');
  useInterval(orders.reload, tab === 'kitchen' ? 5000 : 30_000);
  const [blocking, setBlocking] = useState(null);
  const saveOrders = () => downloadCsv('orders.csv', [['Order', 'Date', 'Status', 'Item', 'Choice', 'Pieces', 'Price', 'City'], ...orders.data.flatMap((order) => order.items.map((line) => [shortId(order._id), day(order.createdAt), order.status, line.name, line.choice, line.qty, line.price, order.shipTo.city]))]);
  const error = summary.error || products.error || orders.error;
  if (!summary.data || !products.data || !orders.data || (restaurant.loading && !restaurant.data)) return error ? <div className="wrap py-8"><Notice tone="error">{error}</Notice></div> : <Loading />;
  const refresh = () => [summary, products, orders, questions].forEach(({ reload }) => reload());
  const s = summary.data;

  return (
    <div className="wrap py-8">
      {blocking && <BlockNights product={blocking} onClose={() => setBlocking(null)} onDone={products.reload} />}
      <PageHead title={restaurant.data?.name || 'Business desk'} scene={{ scene: 'hub', id: restaurant.data ? 'Food' : 'Grocery' }} action={<Button variant="primary" onClick={() => setEditing({})}>Add a listing</Button>} />
      <div className="mt-8"><Tabs label="Show" value={tab} onChange={setTab} tabs={[...(restaurant.data ? [['kitchen', 'Live orders', orders.data.filter((order) => order.status === 'Placed' && !order.acceptedAt && order.canUpdate).length]] : []), ['listings', restaurant.data ? 'Menu' : 'Listings', s.listings], ['restaurant', 'Restaurant'], ['orders', 'Orders', orders.data.filter((order) => order.next.length || order.returnRequest?.status === 'asked').length], ['questions', 'Questions', questions.data?.length], ...(guests.data?.length ? [['guests', 'Guests', guests.data.length]] : []), ['payouts', 'Payouts']]} /></div>

      <div key={tab} className="turn-over">
        {tab === 'kitchen' && <KitchenBoard orders={orders.data} onChange={refresh} />}
        {tab === 'listings' && (products.data.length === 0
          ? <Empty title="No listings yet" action={<Button variant="primary" onClick={() => setEditing({})}>Add your first listing</Button>}>Add a name, a price and a photo. We look at it, then it goes on sale.</Empty>
          : (
            <ul className="block-card divide-y">
              {products.data.map((product) => (
                <li key={product._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <Photo src={photoAt(product.images[0], 140)} className="size-14 rounded-[10px]" />
                  <div className="min-w-0 flex-1 basis-52"><Link to={`/product/${product._id}`} className="font-semibold hover:underline">{product.name}</Link><p className="text-soft">{serviceById(product.serviceType)?.name}, {product.category}</p>{product.review === 'waiting' && <p className="font-semibold">Being checked, not on sale yet</p>}{product.review === 'declined' && <p className="font-semibold text-brick">Not approved.{product.reviewNote && ` ${product.reviewNote}`} Edit it to try again.</p>}</div>
                  <p className="w-24 tabular-nums">{inr(product.price)}</p>
                  <p className={`w-24 tabular-nums ${product.stock === 0 ? 'font-semibold text-brick' : ''}`}>{product.stock === 0 ? 'Sold out' : `${product.stock} left`}</p>
                  <div className="flex flex-wrap gap-2">{product.serviceType === 'Stay' && <Button small onClick={() => setBlocking(product)}>Free nights</Button>}<Button small onClick={() => setEditing(product)}>Edit<span className="sr-only"> {product.name}</span></Button><Button small onClick={() => setRemoving(product)}>Remove<span className="sr-only"> {product.name}</span></Button></div>
                </li>
              ))}
            </ul>
          ))}
        {tab === 'questions' && (questions.data?.length ? <ul className="roll grid gap-4 md:grid-cols-2">{questions.data.map((question) => <QuestionCard key={question._id} question={question} onChange={questions.reload} />)}</ul> : <Empty title="No open questions">When someone asks about your items, you can answer here.</Empty>)}
        {tab === 'restaurant' && <RestaurantDesk onAddDish={() => setEditing({ serviceType: 'Food', category: 'Indian' })} />}
        {tab === 'payouts' && (payouts.data ? <Statement weeks={payouts.data} /> : <Loading />)}
        {tab === 'guests' && <ul className="roll grid gap-4 md:grid-cols-2">{guests.data.map((stay) => <li key={stay._id} className="block-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl">{stay.guest}</h3><Status value={stay.status} /></div><p>{stay.serviceName}</p><p className="text-soft">{day(stay.dates.checkIn)} to {day(stay.dates.checkOut)}, {stay.guests} {stay.guests === 1 ? 'guest' : 'guests'}{stay.phone && `, ${stay.phone}`}</p><Button small className="mt-3" onClick={() => setChatting(stay)}>Messages</Button><p className="mt-2 text-xl font-semibold tabular-nums">{inr(stay.totalPrice)}</p></li>)}</ul>}
        {tab === 'orders' && orders.data.length > 0 && <Button small className="mb-4" onClick={saveOrders}>Download as a spreadsheet</Button>}
        {tab === 'orders' && (orders.data.length === 0 ? <Empty title="No orders yet">Orders with your items will appear here.</Empty> : <ul className="roll grid gap-4 md:grid-cols-2">{orders.data.map((order) => <OrderCard key={order._id} order={order} onChange={refresh} />)}</ul>)}
      </div>
      <div className="mt-10"><Figures items={[{ name: 'Sales', value: s.revenue, money: true }, { name: 'Pieces sold', value: s.units }, { name: 'Orders', value: s.orders }, { name: 'Listings', value: s.listings, note: s.soldOut > 0 ? `${s.soldOut} sold out` : undefined }]} /></div>
      <div className="mt-6"><DailySales days={s.daily} series={[['sales', 'Sales']]} /></div>
      {editing && <ListingForm product={editing._id ? editing : null} start={editing._id ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {chatting && <StayChat booking={chatting} onClose={() => setChatting(null)} />}
      {removing && <RemoveListing product={removing} onClose={() => setRemoving(null)} onDone={refresh} />}
    </div>
  );
}
