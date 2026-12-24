import { useState } from 'react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import { BarList, DailySales, Figures } from '../components/charts';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Pager, Photo, Status, Tabs } from '../components/ui';
import { day, dayAndTime, inr, photoAt, plural, shortId } from '../lib/format';
import Conversation from '../components/Conversation';
import { Kitchens, Payouts } from '../components/AdminMoney';
import PrescriptionChecks, { IngredientChecks } from '../components/PrescriptionChecks';
import RestaurantChecks from '../components/RestaurantChecks';
import ShareWhere from '../components/ShareWhere';
import SkillPicker from '../components/SkillPicker';
import { downloadCsv } from '../lib/csv';
import { useAction, useApi, useDebounced, useTitle } from '../lib/hooks';
import { serviceById } from '../lib/services';
import useAuthStore from '../store/useAuthStore';

const ROLES = { user: 'Customer', seller: 'Seller', captain: 'Captain', pharmacist: 'Pharmacist', admin: 'Admin' };
const STATUSES = ['Placed', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled', 'Returned'];
const FLOW = { Placed: ['Packed', 'Cancelled'], Packed: ['Out for delivery', 'Cancelled'], 'Out for delivery': ['Delivered'], Delivered: [], Cancelled: [], Returned: [] };
const Problem = ({ api: { error, reload } }) => <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>;

function Overview({ stats }) {
  return (
    <div className="arrives grid gap-6">
      <Figures items={[{ name: 'Sales', value: stats.revenue, money: true }, { name: 'Orders', value: stats.orders }, { name: 'Bookings', value: stats.bookings }, { name: 'Active accounts', value: stats.users }]} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <DailySales days={stats.daily} />
        <BarList title="Goods sold by shop" rows={stats.byService.map((row) => ({ name: serviceById(row.name)?.name || row.name, value: row.revenue }))} empty="Nothing sold yet." />
      </div>
      <section className="block-card p-5">
        <h2 className="mb-2 text-2xl">Running low</h2>
        {stats.lowStock.length === 0 && <p className="text-soft">Every item has at least 10 in stock.</p>}
        <ul className="divide-y">{stats.lowStock.map((p) => <li key={p._id} className="flex justify-between gap-4 py-2.5"><span>{p.name} <span className="text-soft">{serviceById(p.serviceType)?.name}</span></span><span className={`tabular-nums ${p.stock === 0 ? 'font-semibold text-brick' : ''}`}>{p.stock === 0 ? 'Sold out' : `${p.stock} left`}</span></li>)}</ul>
      </section>
    </div>
  );
}

function Orders({ onChange }) {
  const [filter, setFilter] = useState({ status: '', page: 1 });
  const list = useApi('/orders', { page: filter.page, ...(filter.status && { status: filter.status }) });
  const [busy, setBusy] = useState(null);
  const change = async (order, path, body, done) => {
    setBusy(order._id);
    try {
      await api.patch(`/orders/${order._id}/${path}`, body);
      toast.success(`Order ${shortId(order._id)}: ${done}`);
    } catch (error) {
      toast.error(messageFrom(error));
    }
    setBusy(null);
    list.reload();
    onChange();
  };
  return (
    <>
      <div className="scroll-row mb-4" role="group" aria-label="Status">{['', ...STATUSES].map((status) => <button key={status} type="button" className="chip" aria-pressed={filter.status === status} onClick={() => setFilter({ status, page: 1 })}>{status || 'Every status'}</button>)}</div>
      {list.error && <Problem api={list} />}
      {!list.data && !list.error && <Loading />}
      {list.data?.orders.length === 0 && <Empty title="No orders here">Choose another status to see more.</Empty>}
      <ul className="roll grid gap-3">
        {list.data?.orders.map((order) => (
          <li key={order._id} className="block-card flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
            <div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{shortId(order._id)}, {order.user?.name || 'Deleted account'}</p><p className="truncate text-soft">{order.orderItems.filter((line) => !line.gone).map((line) => `${line.qty} × ${line.name}`).join(', ')}</p><p className="text-soft">{dayAndTime(order.createdAt)}, {order.shippingAddress.city}</p>{order.status === 'Out for delivery' && <><p className="wrap-anywhere">{order.shippingAddress.address}, {order.shippingAddress.postalCode}{order.phone && <>, <a className="link" href={`tel:${order.phone}`}>{order.phone}</a></>}{order.shippingAddress.at?.lat && <>, <a className="link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${order.shippingAddress.at.lat}&mlon=${order.shippingAddress.at.lng}#map=16/${order.shippingAddress.at.lat}/${order.shippingAddress.at.lng}`}>on the map</a></>}</p><ShareWhere path={`/orders/${order._id}/location`} who="the customer" /></>}{order.giftPrice > 0 && <p className="font-semibold">Gift: wrap it and leave the prices out.{order.gift?.message && ` Card: “${order.gift.message}”`}</p>}</div>
            <Status value={order.status} />
            <p className="font-semibold text-lg tabular-nums">{inr(order.totalPrice)}</p>
            <div className="flex gap-2">{FLOW[order.status].map((status) => <Button key={status} small disabled={busy === order._id} onClick={() => change(order, 'status', { status }, status.toLowerCase())}>{status === 'Cancelled' ? 'Cancel' : status}<span className="sr-only"> order {shortId(order._id)}</span></Button>)}</div>
            {order.returnRequest?.status === 'asked' && <div className="flex w-full flex-wrap items-center gap-3 border-t pt-3"><p className="min-w-0 flex-1 basis-60"><strong>Return asked:</strong> {order.returnRequest.reason}</p><Button small variant="primary" disabled={busy === order._id} onClick={() => change(order, 'return', { accept: true }, 'return accepted')}>Accept return</Button><Button small disabled={busy === order._id} onClick={() => change(order, 'return', { accept: false }, 'return declined')}>Decline</Button></div>}
          </li>
        ))}
      </ul>
      {list.data?.orders.length > 0 && <Button small className="mt-4" onClick={() => downloadCsv('orders.csv', [['Order', 'Date', 'Status', 'Customer', 'City', 'Items', 'Discount', 'Total'], ...list.data.orders.map((order) => [shortId(order._id), day(order.createdAt), order.status, order.user?.name, order.shippingAddress.city, order.orderItems.filter((line) => !line.gone).map((line) => `${line.qty} x ${line.name}`).join('; '), order.discount, order.totalPrice])])}>Download this page as a spreadsheet</Button>}
      {list.data && <Pager page={list.data.page} pages={list.data.pages} onPage={(page) => setFilter({ ...filter, page })} />}
    </>
  );
}

function Skills({ person, onClose, onDone }) {
  const [skills, setSkills] = useState(person.skills);
  const save = useAction(async () => {
    await api.put(`/admin/captains/${person._id}/skills`, { skills });
    toast.success(`${person.name}'s jobs are changed`);
    onDone();
    onClose();
  });
  return (
    <Dialog title={`Jobs for ${person.name}`} onClose={onClose}>
      <div className="grid gap-4">
        <SkillPicker label="They only see jobs of these kinds" value={skills} onChange={setSkills} />
        {save.error && <Notice tone="error">{save.error}</Notice>}
        <Button variant="primary" className="justify-self-start" busy={save.busy} disabled={!skills.length} onClick={save.run}>Save</Button>
      </div>
    </Dialog>
  );
}

function ChangePerson({ change, onClose, onDone }) {
  const { person, body, text } = change;
  const save = useAction(async () => {
    await api.patch(`/admin/users/${person._id}`, body);
    toast.success('Account updated');
    onDone();
    onClose();
  });
  return (
    <Dialog title="Change this account?" onClose={onClose}>
      <p>{text} They are signed out on every device so the change applies at once.</p>
      {save.error && <Notice tone="error" className="mt-3">{save.error}</Notice>}
      <div className="mt-5 flex flex-wrap gap-3"><Button variant={body.status === 'suspended' ? 'danger' : 'primary'} busy={save.busy} onClick={save.run}>Change account</Button><Button onClick={onClose}>Go back</Button></div>
    </Dialog>
  );
}

function People() {
  const me = useAuthStore((state) => state.user._id);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  const list = useApi('/admin/users', { page, ...(q && { q }) });
  const [change, setChange] = useState(null);
  const [skilled, setSkilled] = useState(null);
  return (
    <>
      <Field className="mb-4 max-w-md" label="Find by name or email" type="search" maxLength={80} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      {list.error && <Problem api={list} />}
      {!list.data && !list.error && <Loading />}
      {list.data && (
        <>
          <p className="mb-2 text-soft" role="status">{plural(list.data.total, 'account')}</p>
          <ul className="block-card divide-y">
            {list.data.users.map((person) => (
              <li key={person._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
                <div className="min-w-0 flex-1 basis-56"><p className="font-semibold">{person.name}{person._id === me && ' (you)'}{person.status === 'suspended' && <span className="text-brick"> Suspended</span>}</p><p className="truncate text-soft">{person.email}, joined {day(person.createdAt)}</p></div>
                <select className="input !w-auto" aria-label={`Role of ${person.name}`} value={person.role} disabled={person._id === me} onChange={(event) => setChange({ person, body: { role: event.target.value }, text: `${person.name} will become: ${ROLES[event.target.value].toLowerCase()}.` })}>
                  {Object.entries(ROLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
                {person.role === 'captain' && <Button small onClick={() => setSkilled(person)}>Jobs</Button>}
                <Button small disabled={person._id === me} onClick={() => setChange(person.status === 'suspended' ? { person, body: { status: 'active' }, text: `${person.name} will be able to sign in again.` } : { person, body: { status: 'suspended' }, text: `${person.name} will not be able to sign in until you restore the account.` })}>{person.status === 'suspended' ? 'Restore' : 'Suspend'}<span className="sr-only"> {person.name}</span></Button>
              </li>
            ))}
          </ul>
          <Pager page={list.data.page} pages={list.data.pages} onPage={setPage} />
        </>
      )}
      {skilled && <Skills person={skilled} onClose={() => setSkilled(null)} onDone={list.reload} />}
      {change && <ChangePerson change={change} onClose={() => setChange(null)} onDone={list.reload} />}
    </>
  );
}

function Applications({ onChange }) {
  const list = useApi('/admin/applications');
  const [busy, setBusy] = useState(null);
  const decide = async (application, approve) => {
    setBusy(application._id);
    try {
      await api.post(`/admin/applications/${application._id}/decision`, { approve });
      toast.success(approve ? `${application.businessName} approved` : `${application.businessName} declined`);
    } catch (error) {
      toast.error(messageFrom(error));
    }
    setBusy(null);
    list.reload();
    onChange();
  };
  if (list.error) return <Problem api={list} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty title="No applications waiting">New sellers and captains apply from their account menu.</Empty>;
  return (
    <ul className="roll grid gap-4 md:grid-cols-2">
      {list.data.map((application) => (
        <li key={application._id} className="block-card p-5 [overflow-wrap:anywhere]">
          <h2 className="text-2xl">{application.businessName}</h2>
          <p className="text-soft">{application.user?.name}, {application.user?.email}</p>
          <p className="mt-2">Wants to be a <strong>{application.role}</strong>. Applied {day(application.createdAt)}.</p>
          {application.skills && <p className="mt-2">Says they can do: {application.skills.join(', ')}. Ask for a licence or certificate before you approve.</p>}
          {application.note && <p className="mt-2">{application.note}</p>}
          <div className="mt-4 flex gap-3"><Button small variant="primary" disabled={busy === application._id} onClick={() => decide(application, true)}>Approve</Button><Button small disabled={busy === application._id} onClick={() => decide(application, false)}>Decline</Button></div>
        </li>
      ))}
    </ul>
  );
}

function Listings({ onChange }) {
  const list = useApi('/admin/listings');
  const [notes, setNotes] = useState({});
  const decide = useAction(async (listing, approve) => {
    await api.patch(`/admin/listings/${listing._id}`, { approve, note: notes[listing._id] || undefined, seen: listing.updatedAt });
    toast.success(approve ? `${listing.name} is on sale` : `${listing.name} declined`);
    list.reload();
    onChange();
  });
  if (list.error && !list.data) return <Problem api={list} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty title="No listings waiting">New and changed listings from sellers appear here before they go on sale.</Empty>;
  return (
    <>
      {decide.error && <Notice tone="error" className="mb-4">{decide.error}</Notice>}
      <ul className="roll grid gap-4 md:grid-cols-2">
        {list.data.map((listing) => (
          <li key={listing._id} className="block-card grid gap-3 p-5 [overflow-wrap:anywhere]">
            <div className="scroll-row">{listing.images.map((url) => <Photo key={url} src={photoAt(url, 240)} className="size-28 flex-none rounded-[10px]" />)}</div>
            <div><h2 className="text-2xl">{listing.name}</h2><p className="text-soft">{serviceById(listing.serviceType)?.name}, {listing.category}, {inr(listing.price)}</p><p className="text-soft">From {listing.seller?.name}, {listing.seller?.email}</p></div>
            <p>{listing.description}</p>
            <Field label="Note for the seller (optional)" maxLength={200} value={notes[listing._id] || ''} onChange={(event) => setNotes({ ...notes, [listing._id]: event.target.value })} />
            <div className="flex flex-wrap gap-2"><Button small variant="primary" busy={decide.busy} onClick={() => decide.run(listing, true)}>Put on sale</Button><Button small busy={decide.busy} onClick={() => decide.run(listing, false)}>Decline</Button></div>
          </li>
        ))}
      </ul>
    </>
  );
}

function HelpDesk() {
  const list = useApi('/help/all');
  if (list.error && !list.data) return <Problem api={list} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty title="Nobody is waiting">Questions from customers appear here, oldest first.</Empty>;
  return <div className="arrives grid gap-4">{list.data.map((ticket) => <Conversation key={ticket._id} ticket={ticket} side="team" title={<p className="text-soft">{ticket.user?.name}, {ticket.user?.email}{ticket.order && `, order ${shortId(ticket.order)}`}</p>} onChange={list.reload} />)}</div>;
}

const NEW_OFFER = { code: '', text: '', percent: '', maxOff: '', minSpend: '', serviceType: '' };

function Offers() {
  const list = useApi('/admin/offers');
  const [form, setForm] = useState(NEW_OFFER);
  const bind = (name) => ({ value: form[name], error: create.fields[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
  const create = useAction(async () => {
    await api.post('/admin/offers', { ...form, minSpend: form.minSpend || 0, serviceType: form.serviceType || undefined });
    toast.success(`${form.code.toUpperCase()} is live`);
    setForm(NEW_OFFER);
    list.reload();
  });
  const flip = useAction(async (offer) => {
    await api.patch(`/admin/offers/${offer._id}`, { active: !offer.active });
    list.reload();
  });
  if (list.error && !list.data) return <Problem api={list} />;
  if (!list.data) return <Loading />;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
      <ul className="roll grid gap-3">
        {list.data.map((offer) => <li key={offer._id} data-hue={offer.serviceType} className="block-card flex flex-wrap items-center justify-between gap-3 p-4"><span className={offer.active ? '' : 'opacity-60'}><strong className="tracking-wide">{offer.code}</strong><span className="block text-soft">{offer.text}</span></span><Button small busy={flip.busy} onClick={() => flip.run(offer)}>{offer.active ? 'Stop' : 'Start again'}<span className="sr-only"> {offer.code}</span></Button></li>)}
      </ul>
      <form className="block-card grid gap-4 p-5" onSubmit={(event) => { event.preventDefault(); create.run(); }}>
        <h2 className="text-2xl">New offer</h2>
        <Field label="Code" required minLength={4} maxLength={20} pattern="[A-Za-z0-9]+" title="Letters and digits only" autoComplete="off" placeholder="DIWALI25" {...bind('code')} />
        <Field label="What people read" required minLength={5} maxLength={120} placeholder="25% off shopping over ₹1,500" {...bind('text')} />
        <Field label="Shop">{(control) => <select {...control} className="input" value={form.serviceType} onChange={(event) => setForm({ ...form, serviceType: event.target.value })}><option value="">Every shop</option>{['Shopping', 'Food', 'Grocery', 'Pharmacy'].map((id) => <option key={id} value={id}>{serviceById(id).name}</option>)}</select>}</Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Percent" type="number" required min="1" max="80" {...bind('percent')} />
          <Field label="Up to ₹" type="number" required min="1" {...bind('maxOff')} />
          <Field label="Over ₹" type="number" min="0" {...bind('minSpend')} />
        </div>
        {create.error && !Object.keys(create.fields).length && <Notice tone="error">{create.error}</Notice>}
        <Button type="submit" variant="primary" busy={create.busy}>Start this offer</Button>
      </form>
    </div>
  );
}

const ACTIONS = { 'restaurant.approve': 'approved the restaurant', 'restaurant.decline': 'declined the restaurant', 'medicine.ingredient': 'checked the ingredient of', 'captain.skills': 'changed the jobs of a captain', 'review.remove': 'removed a review', 'question.remove': 'removed a question', 'kitchen.hours': 'changed kitchen hours', 'payout.settle': 'settled a week', 'listing.approve': 'approved a listing', 'listing.decline': 'declined a listing', 'prescription.approve': 'approved a prescription', 'prescription.decline': 'declined a prescription', 'offer.create': 'started an offer:', 'offer.start': 'restarted an offer:', 'offer.stop': 'stopped an offer:', 'order.return': 'decided a return:', 'user.update': 'changed the account', 'application.approved': 'approved the application of', 'application.rejected': 'declined the application of' };

function History() {
  const list = useApi('/admin/audit');
  if (list.error) return <Problem api={list} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty title="Nothing recorded yet">Role changes, suspensions and decisions are written down here and cannot be edited.</Empty>;
  return (
    <ul className="block-card divide-y">
      {list.data.map((entry) => <li key={entry._id} className="flex flex-wrap justify-between gap-x-6 p-4"><span><strong>{entry.actorName}</strong> {ACTIONS[entry.action] || entry.action} {entry.action.startsWith('user') ? entry.target : ''} <span className="block text-soft">{entry.detail}</span></span><span className="text-soft">{dayAndTime(entry.createdAt)}</span></li>)}
    </ul>
  );
}

export default function Admin() {
  useTitle('Admin desk');
  const [tab, setTab] = useState('overview');
  const stats = useApi('/admin/stats');
  return (
    <div className="wrap py-8">
      <PageHead title="Admin desk" scene={{ scene: 'hub', id: 'Stay' }}>Sales, orders, people and every decision made here.</PageHead>
      <Tabs label="Show" value={tab} onChange={setTab} tabs={[['overview', 'Overview'], ['orders', 'Orders'], ['applications', 'Applications', stats.data?.pendingApplications], ['listings', 'Listings', stats.data?.pendingListings], ['prescriptions', 'Prescriptions'], ['help', 'Help desk'], ['offers', 'Offers'], ['kitchens', 'Kitchens'], ['payouts', 'Payouts'], ['people', 'People'], ['history', 'History']]} />
      <div key={tab} className="turn-over">
        {tab === 'overview' && (stats.error ? <Problem api={stats} /> : stats.data ? <Overview stats={stats.data} /> : <Loading />)}
        {tab === 'orders' && <Orders onChange={stats.reload} />}
        {tab === 'applications' && <Applications onChange={stats.reload} />}
        {tab === 'prescriptions' && <><PrescriptionChecks /><IngredientChecks /></>}
        {tab === 'listings' && <><RestaurantChecks onChange={stats.reload} /><Listings onChange={stats.reload} /></>}
        {tab === 'help' && <HelpDesk />}
        {tab === 'offers' && <Offers />}
        {tab === 'kitchens' && <Kitchens />}
        {tab === 'payouts' && <Payouts />}
        {tab === 'people' && <People />}
        {tab === 'history' && <History />}
      </div>
    </div>
  );
}
