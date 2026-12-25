import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import { BarList, DailySales, Figures } from '../components/charts';
import { Button, Dialog, Empty, Field, Loading, Notice, PageHead, Pager, Photo, Tabs } from '../components/ui';
import { day, dayAndTime, inr, photoAt, plural, shortId } from '../lib/format';
import AdminOrders from '../components/AdminOrders';
import Conversation from '../components/Conversation';
import { Kitchens, Payouts } from '../components/AdminMoney';
import PrescriptionChecks, { IngredientChecks } from '../components/PrescriptionChecks';
import RestaurantChecks from '../components/RestaurantChecks';
import SkillPicker from '../components/SkillPicker';
import { isTrade } from '../lib/skills';
import { useAction, useApi, useDebounced, useInterval, useTitle } from '../lib/hooks';
import { SERVICES, serviceById } from '../lib/services';
import { Link } from '../components/Link';
import useAuthStore from '../store/useAuthStore';

const ROLES = { user: 'Customer', seller: 'Seller', captain: 'Captain', pharmacist: 'Pharmacist', admin: 'Admin' };
const Problem = ({ api: { error, reload } }) => <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>;

const STAGES = { Placed: 'New', Packed: 'Packed', 'Out for delivery': 'On the road', Pending: 'Looking for someone', Confirmed: 'Accepted', Arriving: 'On the way', 'In-Progress': 'Going on' };

/** Orders, live orders, revenue and profit. Everything else is under Manage. */
function Overview({ stats, onOrders }) {
  const live = stats.live.reduce((sum, row) => sum + row.count, 0);
  return (
    <div className="arrives grid gap-6">
      <Figures items={[{ name: 'Revenue', value: stats.revenue, money: true }, { name: 'Profit', value: stats.profit, money: true, note: `${inr(stats.profitToday)} today` }, { name: 'Orders and bookings', value: stats.orders + stats.bookings }, { name: 'Live now', value: live, note: `${plural(stats.onDuty, 'partner')} on duty` }]} />
      {stats.withoutCost > 0 && <Notice>{plural(stats.withoutCost, 'piece')} sold without a cost price, so the profit counts all of what they sold for. Set the cost under a service, For sale.</Notice>}
      {stats.unassigned > 0 && <Notice><p>{plural(stats.unassigned, 'job')} waiting for you to choose a partner. After 30 minutes partners can take them themselves.</p><Button small className="mt-2" onClick={onOrders}>See orders</Button></Notice>}
      <section className="block-card p-5" aria-labelledby="live-now">
        <h2 id="live-now" className="mb-3 flex items-center gap-3 text-2xl"><span className="live-dot" aria-hidden="true" />Live now</h2>
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {SERVICES.map(({ id, name, icon: Icon }) => { const rows = stats.live.filter((row) => row.service === id); return (
            <li key={id} data-hue={id} className="border-t"><Link to={`/admin/${id}`} className="flex items-center gap-3 py-3"><Icon size={22} className="flex-none text-hue" aria-hidden="true" /><span className="min-w-0 flex-1"><strong>{name}</strong><span className="block text-soft">{rows.length ? rows.map((row) => `${row.count} ${STAGES[row.status].toLowerCase()}`).join(', ') : 'Nothing right now'}</span></span><span className="text-2xl font-semibold tabular-nums">{rows.reduce((sum, row) => sum + row.count, 0)}</span></Link></li>
          ); })}
        </ul>
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <DailySales days={stats.daily} />
        <BarList title="Goods sold by shop" rows={stats.byService.map((row) => ({ name: serviceById(row.name)?.name || row.name, value: row.revenue }))} empty="Nothing sold yet." />
      </div>
    </div>
  );
}

/** A photo only an admin may open, so it is fetched with their sign-in. */
function Paper({ id, name, onClose }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let made;
    api.get(`/admin/papers/${id}`, { responseType: 'blob' }).then(({ data }) => { made = URL.createObjectURL(data); setUrl(made); }, () => setError('This photo could not be opened.'));
    return () => URL.revokeObjectURL(made);
  }, [id]);
  return <Dialog title={name} onClose={onClose}>{error ? <Notice tone="error">{error}</Notice> : url ? <img src={url} alt={name} className="max-h-[70vh] w-full object-contain" /> : <Loading />}</Dialog>;
}

const PAPER = { selfie: 'Photo of the person', pan: 'PAN card', licence: 'Driving licence', rc: 'RC book', certificate: 'Trade certificate' };
function Papers({ application }) {
  const [open, setOpen] = useState(null);
  const { papers = {}, photos } = application;
  return (
    <div className="mt-3 rounded-[12px] border p-4">
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">{[['PAN', papers.pan], ['Licence', papers.licence], ['Valid until', papers.licenceUntil], ['Vehicle', papers.rc]].filter(([, value]) => value).map(([name, value]) => <div key={name}><dt className="inline text-soft">{name}: </dt><dd className="inline font-semibold">{value}</dd></div>)}</dl>
      <div className="my-3 flex flex-wrap gap-2">{photos.map((photo) => <Button key={photo._id} small onClick={() => setOpen(photo)}>{PAPER[photo.kind]}</Button>)}</div>
      <p className="text-soft">Compare the photos with the numbers. Look the licence and vehicle up on <a className="link" href="https://parivahan.gov.in" target="_blank" rel="noreferrer">parivahan.gov.in</a>. Opening a photo is written down in the history.</p>
      {open && <Paper id={open._id} name={PAPER[open.kind]} onClose={() => setOpen(null)} />}
    </div>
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
      <div className="mt-5 flex flex-wrap gap-3"><Button hold variant={body.status === 'suspended' ? 'danger' : 'primary'} busy={save.busy} onClick={save.run}>Change account</Button><Button onClick={onClose}>Go back</Button></div>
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
  const [reasons, setReasons] = useState({});
  const decide = async (application, approve) => {
    setBusy(application._id);
    try {
      await api.post(`/admin/applications/${application._id}/decision`, { approve, reason: reasons[application._id] || undefined });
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
          <p className="mt-2">Wants to be a <strong>{application.role !== 'captain' ? 'seller' : application.skills?.some(isTrade) ? 'home help professional' : 'delivery partner'}</strong>. Applied {day(application.createdAt)}.</p>
          {application.skills && <p className="mt-2">Says they can do: {application.skills.join(', ')}.</p>}
          {application.role === 'captain' && <Papers application={application} />}
          {application.note && <p className="mt-2">{application.note}</p>}
          <Field className="mt-3" label="If you decline, why? (optional)" maxLength={200} value={reasons[application._id] || ''} onChange={(event) => setReasons({ ...reasons, [application._id]: event.target.value })} />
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
        <Field label="Shop">{(control) => <select {...control} className="input" value={form.serviceType} onChange={(event) => setForm({ ...form, serviceType: event.target.value })}><option value="">Every shop</option>{SERVICES.map(({ id }) => <option key={id} value={id}>{serviceById(id).name}</option>)}</select>}</Field>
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
  const [part, setPart] = useState('overview');
  const [tab, setTab] = useState('applications');
  const stats = useApi('/admin/stats');
  useInterval(stats.reload, 15_000);
  const waiting = (stats.data?.pendingApplications || 0) + (stats.data?.pendingListings || 0);
  return (
    <div className="wrap py-8">
      <PageHead title="Admin desk" scene={{ scene: 'hub', id: 'Stay' }}>Orders, what is live, revenue and profit.</PageHead>
      <nav className="scroll-row mb-5" aria-label="One service at a time">{SERVICES.map(({ id, name, icon: Icon }) => <Link key={id} to={`/admin/${id}`} data-hue={id} className="chip !min-h-12"><Icon size={19} className="text-hue" aria-hidden="true" />{name}</Link>)}</nav>
      <Tabs label="Show" value={part} onChange={setPart} tabs={[['overview', 'Overview'], ['orders', 'Orders'], ['manage', 'Manage', waiting]]} />
      {part === 'overview' && (stats.data ? <Overview stats={stats.data} onOrders={() => setPart('orders')} /> : stats.error ? <Problem api={stats} /> : <Loading />)}
      {part === 'orders' && <AdminOrders onChange={stats.reload} />}
      {part === 'manage' && <><Tabs label="Manage" value={tab} onChange={setTab} tabs={[['applications', 'Applications', stats.data?.pendingApplications], ['listings', 'Listings', stats.data?.pendingListings], ['prescriptions', 'Prescriptions'], ['help', 'Help desk'], ['offers', 'Offers'], ['kitchens', 'Kitchens'], ['payouts', 'Payouts'], ['people', 'People'], ['history', 'History']]} />
      <div key={tab} className="turn-over">
        {tab === 'applications' && <Applications onChange={stats.reload} />}
        {tab === 'prescriptions' && <><PrescriptionChecks /><IngredientChecks /></>}
        {tab === 'listings' && <><RestaurantChecks onChange={stats.reload} /><Listings onChange={stats.reload} /></>}
        {tab === 'help' && <HelpDesk />}
        {tab === 'offers' && <Offers />}
        {tab === 'kitchens' && <Kitchens />}
        {tab === 'payouts' && <Payouts />}
        {tab === 'people' && <People />}
        {tab === 'history' && <History />}
      </div></>}
    </div>
  );
}
