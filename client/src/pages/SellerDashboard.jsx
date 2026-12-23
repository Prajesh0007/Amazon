import { useState } from 'react';
import { Link } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Figures } from '../components/charts';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Photo, Status, Tabs } from '../components/ui';
import { day, inr, photoAt, shortId } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import { serviceById } from '../lib/services';
import useAppStore from '../store/useAppStore';

const CATEGORIES = {
  Shopping: ['Electronics', 'Computing', 'Smart Home', 'Fashion', 'Sports'],
  Food: ['Burger', 'Pizza', 'Sushi', 'Indian', 'Italian', 'Mexican', 'Salads', 'Drinks', 'Desserts'],
  Grocery: ['Fruits', 'Vegetables', 'Dairy', 'Bakery', 'Snacks', 'Staples', 'Drinks'],
  Pharmacy: ['Medicine', 'Wellness', 'Personal Care', 'Devices'],
};
const NEW = { name: '', serviceType: 'Shopping', category: 'Electronics', price: '', stock: '', brand: '', timeToDeliver: '', isVeg: true, description: '', images: '' };
const BUTTONS = { Packed: 'Mark as packed', 'Out for delivery': 'Send out', Delivered: 'Mark as delivered' };

function ListingForm({ product, onClose, onSaved }) {
  const [form, setForm] = useState(product ? { ...NEW, ...product, price: String(product.price), stock: String(product.stock), images: product.images.join('\n') } : NEW);
  const canWrite = useAppStore((state) => state.health?.aiWriting);
  const bind = (name) => ({ value: form[name] ?? '', onChange: (event) => setForm({ ...form, [name]: event.target.value }), error: save.fields[name] });
  const save = useAction(async () => {
    const body = {
      name: form.name, serviceType: form.serviceType, category: form.category, price: Number(form.price), stock: Number(form.stock), description: form.description,
      images: form.images.split(/\s+/).filter(Boolean), brand: form.brand || (product ? '' : undefined), timeToDeliver: form.timeToDeliver || (product ? '' : undefined), isVeg: form.serviceType === 'Food' ? form.isVeg : undefined,
    };
    if (product) await api.put(`/seller/products/${product._id}`, body);
    else await api.post('/seller/products', body);
    toast.success(product ? 'Listing saved' : 'Listing published');
    onSaved();
    onClose();
  });
  const write = useAction(async () => {
    const { data } = await api.post('/ai/generate-desc', { name: form.name, specs: [form.brand, form.category].filter(Boolean).join(', ') });
    setForm((old) => ({ ...old, description: data.description }));
  });
  const imageError = Object.entries(save.fields).find(([name]) => name.startsWith('images'))?.[1];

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
        <Field label="Price in rupees" type="number" required min="1" step="0.01" inputMode="decimal" {...bind('price')} />
        <Field label="Pieces in stock" type="number" required min="0" step="1" inputMode="numeric" {...bind('stock')} />
        <Field label="Brand (optional)" maxLength={60} {...bind('brand')} />
        <Field label="Delivery time (optional)" maxLength={40} placeholder="2 days" {...bind('timeToDeliver')} />
        {form.serviceType === 'Food' && <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" className="size-5 accent-[var(--leaf)]" checked={form.isVeg} onChange={(e) => setForm({ ...form, isVeg: e.target.checked })} /> This dish is vegetarian</label>}
        <Field className="sm:col-span-2" label="Description" error={save.fields.description || write.error}>
          {(control) => <textarea {...control} className="input" required minLength={10} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        {canWrite && <Button small className="justify-self-start sm:col-span-2" busy={write.busy} disabled={form.name.length < 3} onClick={write.run}>Write a draft for me</Button>}
        <Field className="sm:col-span-2" label="Photo links" hint="One https link per line, up to 6" error={imageError}>
          {(control) => <textarea {...control} className="input" required value={form.images} onChange={(e) => setForm({ ...form, images: e.target.value })} />}
        </Field>
        {save.error && !Object.keys(save.fields).length && <Notice tone="error" className="sm:col-span-2">{save.error}</Notice>}
        <div className="flex flex-wrap gap-3 sm:col-span-2"><Button type="submit" variant="primary" busy={save.busy}>{product ? 'Save listing' : 'Publish listing'}</Button><Button onClick={onClose}>Cancel</Button></div>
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
      <div className="mt-5 flex flex-wrap gap-3"><Button variant="danger" busy={remove.busy} onClick={remove.run}>Remove listing</Button><Button onClick={onClose}>Keep it</Button></div>
    </Dialog>
  );
}

function OrderCard({ order, onChange }) {
  const move = useAction(async (status) => {
    await api.patch(`/orders/${order._id}/status`, { status });
    toast.success(`Order ${shortId(order._id)}: ${status.toLowerCase()}`);
    onChange();
  });
  return (
    <li className="block-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl">Order {shortId(order._id)}</h3><Status value={order.status} /></div>
      <p className="text-soft">{day(order.createdAt)}</p>
      <ul className="my-3 grid gap-2">{order.items.map((line) => <li key={line.product} className="flex items-center gap-3"><Photo src={photoAt(line.image, 100)} className="size-10 rounded-[8px]" /><span className="min-w-0 flex-1 truncate">{line.name}</span><span className="tabular-nums text-soft">{line.qty} × {inr(line.price)}</span></li>)}</ul>
      <p>Send to {[order.shipTo.address, order.shipTo.city, order.shipTo.postalCode].filter(Boolean).join(', ')}</p>
      {!order.canUpdate && <p className="mt-1 text-soft">This order also has items from other sellers, so the town office sends it out.</p>}
      {move.error && <Notice tone="error" className="mt-3">{move.error}</Notice>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-xl tabular-nums">{inr(order.itemsTotal)}</p>
        {order.next.map((status) => <Button key={status} small variant="primary" busy={move.busy} onClick={() => move.run(status)}>{BUTTONS[status]}</Button>)}
      </div>
    </li>
  );
}

export default function SellerDashboard() {
  useTitle('Seller desk');
  const [tab, setTab] = useState('listings');
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const summary = useApi('/seller/summary');
  const products = useApi('/seller/products');
  const orders = useApi('/seller/orders');
  const error = summary.error || products.error || orders.error;
  if (!summary.data || !products.data || !orders.data) return error ? <div className="wrap py-8"><Notice tone="error">{error}</Notice></div> : <Loading />;
  const refresh = () => [summary, products, orders].forEach(({ reload }) => reload());
  const s = summary.data;

  return (
    <div className="wrap py-8">
      <PageHead title="Seller desk" scene={{ scene: 'hub', id: 'Grocery' }} action={<Button variant="primary" onClick={() => setEditing({})}>Add a listing</Button>} />
      <Figures items={[{ name: 'Sales', value: s.revenue, money: true }, { name: 'Pieces sold', value: s.units }, { name: 'Orders', value: s.orders }, { name: 'Listings', value: s.listings, note: s.soldOut > 0 ? `${s.soldOut} sold out` : undefined }]} />
      <div className="mt-8"><Tabs label="Show" value={tab} onChange={setTab} tabs={[['listings', 'Listings', s.listings], ['orders', 'Orders', orders.data.filter((order) => order.next.length).length]]} /></div>

      <div key={tab} className="turn-over">
        {tab === 'listings' && (products.data.length === 0
          ? <Empty title="No listings yet" action={<Button variant="primary" onClick={() => setEditing({})}>Add your first listing</Button>}>Add a name, a price and a photo, and it goes on sale at once.</Empty>
          : (
            <ul className="block-card divide-y">
              {products.data.map((product) => (
                <li key={product._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <Photo src={photoAt(product.images[0], 140)} className="size-14 rounded-[10px]" />
                  <div className="min-w-0 flex-1 basis-52"><Link to={`/product/${product._id}`} className="font-semibold hover:underline">{product.name}</Link><p className="text-soft">{serviceById(product.serviceType)?.name}, {product.category}</p></div>
                  <p className="w-24 tabular-nums">{inr(product.price)}</p>
                  <p className={`w-24 tabular-nums ${product.stock === 0 ? 'font-semibold text-brick' : ''}`}>{product.stock === 0 ? 'Sold out' : `${product.stock} left`}</p>
                  <div className="flex gap-2"><Button small onClick={() => setEditing(product)}>Edit<span className="sr-only"> {product.name}</span></Button><Button small onClick={() => setRemoving(product)}>Remove<span className="sr-only"> {product.name}</span></Button></div>
                </li>
              ))}
            </ul>
          ))}
        {tab === 'orders' && (orders.data.length === 0 ? <Empty title="No orders yet">Orders with your items will appear here.</Empty> : <ul className="roll grid gap-4 md:grid-cols-2">{orders.data.map((order) => <OrderCard key={order._id} order={order} onChange={refresh} />)}</ul>)}
      </div>
      {editing && <ListingForm product={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={refresh} />}
      {removing && <RemoveListing product={removing} onClose={() => setRemoving(null)} onDone={refresh} />}
    </div>
  );
}
