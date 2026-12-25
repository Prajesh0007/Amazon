import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import AdminOrders from '../components/AdminOrders';
import AssignPartner from '../components/AssignPartner';
import { DailySales, Figures } from '../components/charts';
import HubHero, { Sheet } from '../components/HubHero';
import { Link } from '../components/Link';
import { Button, Empty, Field, Loading, Notice, Photo, Stars, Status, Tabs } from '../components/ui';
import { day, dayAndTime, inr, photoAt, plural } from '../lib/format';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';
import { SERVICES, isBooked, serviceById } from '../lib/services';

const TITLES = { Shopping: 'Run the shopping centre', Food: 'Run the restaurants', Grocery: 'Run the market', Pharmacy: 'Run the pharmacy', Stay: 'Run the stays', Ride: 'Run the rides', HomeService: 'Run home help' };

function Item({ item, booked, onDone }) {
  const [form, setForm] = useState(null);
  const own = !item.seller && !item.variants;
  const save = useAction(async (body) => {
    await api.patch(`/admin/items/${item._id}`, body);
    toast.success('Saved');
    setForm(null);
    onDone();
  });
  return (
    <li className={`block-card grid gap-3 p-4 ${item.isActive ? '' : 'opacity-70'}`}>
      <div className="flex gap-3">
        <Photo src={photoAt(item.images?.[0], 140)} className="size-16 flex-none rounded-[12px]" />
        <div className="min-w-0"><h3 className="leading-snug wrap-anywhere">{item.name}</h3><p className="text-soft">{inr(item.price)}{!booked && `, ${item.stock} in stock`}{!item.isActive && ', off sale'}</p></div>
      </div>
      {form ? (
        <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.run({ price: Number(form.price), ...(!booked && form.cost !== '' && { cost: Number(form.cost) }), ...(!booked && { stock: Number(form.stock), stockWas: item.stock }) }); }}>
          <div className="grid grid-cols-2 gap-3"><Field label="Price in ₹" type="number" min="1" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />{!booked && <Field label="In stock" type="number" min="0" required value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} />}</div>
          {!booked && <Field label="What it cost you in ₹" hint="Only for your profit" type="number" min="0" value={form.cost} onChange={(event) => setForm({ ...form, cost: event.target.value })} />}
          <div className="flex gap-2 pb-1"><Button small type="submit" variant="primary" busy={save.busy}>Save</Button><Button small onClick={() => setForm(null)}>Go back</Button></div>
        </form>
      ) : <div className="flex flex-wrap gap-2 pb-1">{own ? <Button small onClick={() => setForm({ price: item.price, stock: item.stock, cost: item.cost ?? '' })}>Change<span className="sr-only"> {item.name}</span></Button> : <span className="self-center text-soft">Priced by its seller</span>}<Button small hold={item.isActive} busy={save.busy} onClick={() => save.run({ isActive: !item.isActive })}>{item.isActive ? 'Take off sale' : 'Put on sale'}</Button></div>}
      {save.error && <Notice tone="error">{save.error}</Notice>}
    </li>
  );
}

const Live = ({ bookings, onAssign }) => (bookings.length === 0 ? <Empty title="Nothing is going on right now">New bookings appear here by themselves.</Empty> : (
  <ul className="roll grid gap-4 md:grid-cols-2">
    {bookings.map((booking) => (
      <li key={booking._id} className="block-card grid gap-1 p-5">
        <div className="flex items-start justify-between gap-3"><h3 className="text-xl wrap-anywhere">{booking.serviceName}</h3><Status value={booking.status} /></div>
        <p className="text-soft">{booking.user?.name || 'Deleted account'}, {inr(booking.totalPrice)}</p>
        {booking.dates?.checkIn && <p>{day(booking.dates.checkIn)} to {day(booking.dates.checkOut)}</p>}
        {booking.pickupLocation?.address && <p className="wrap-anywhere">{booking.pickupLocation.address} to {booking.dropLocation?.address}</p>}
        {booking.address && <p className="wrap-anywhere">{booking.address}</p>}
        {booking.status === 'Pending' && booking.skill && <Button small variant="primary" className="mb-1 justify-self-start" onClick={() => onAssign(booking)}>Assign partner</Button>}
        {booking.scheduledFor && <p>{dayAndTime(booking.scheduledFor)}</p>}
        <p className="font-semibold">{booking.captain ? `With ${booking.captain.name}` : booking.helper ? `${booking.helper.name} meets the guests` : 'Nobody has taken it yet'}</p>
      </li>
    ))}
  </ul>
));

/** One service, run from its own building. */
export default function AdminService() {
  const { id } = useParams();
  const service = serviceById(id);
  useTitle(service ? `${service.name} admin` : 'Admin');
  const [tab, setTab] = useState('live');
  const [giving, setGiving] = useState(null);
  const { data, error, reload } = useApi(service ? `/admin/service/${id}` : null);
  useInterval(reload, 15_000);
  if (!service) return <Navigate to="/admin" replace />;
  const booked = isBooked(id);
  return (
    <div data-hue={id}>
      <HubHero desk key={id} id={id} title={TITLES[id]} text="What is happening now, what is for sale and who brings it.">
        <Link to="/admin" className="btn btn-plain">Whole town</Link>
      </HubHero>
      <Sheet>
        <div className="wrap pt-8">
          <nav className="scroll-row mb-6" aria-label="Services">{SERVICES.map(({ id: other, name, icon: Icon }) => <Link key={other} to={`/admin/${other}`} data-hue={other} className="chip !min-h-12" aria-current={other === id ? 'page' : undefined}><Icon size={19} aria-hidden="true" />{name}</Link>)}</nav>
          {giving && <AssignPartner path="bookings" id={giving._id} service={id} onClose={() => setGiving(null)} onDone={reload} />}
          {error && <Notice tone="error">{error}</Notice>}
          {!data && !error && <Loading />}
          {data && (
            <div className="grid gap-6">
              <Figures items={[{ name: 'Sales', value: data.revenue, money: true }, { name: booked ? 'Bookings' : 'Orders', value: data.count }, { name: 'Happening now', value: data.live }, { name: 'Partners on duty', value: data.partners.filter((one) => one.onDuty).length, note: `of ${data.partners.length}` }]} />
              <DailySales days={data.daily} title="Sales in the last 7 days" series={[['sales', 'Sales']]} />
              <Tabs label="Show" value={tab} onChange={setTab} tabs={[['live', booked ? 'Bookings' : 'Orders', data.live], ['items', 'For sale'], ['partners', 'Partners']]} />
              <div key={tab} className="turn-over">
                {tab === 'live' && (booked ? <Live bookings={data.bookings} onAssign={setGiving} /> : <AdminOrders key={id} service={id} onChange={reload} />)}
                {tab === 'items' && <ul className="roll grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((item) => <Item key={item._id} item={item} booked={booked} onDone={reload} />)}</ul>}
                {tab === 'partners' && (data.partners.length === 0 ? <Empty title="No partners yet">People apply under “Work with us”. You approve them in the admin desk, under Applications.</Empty> : (
                  <ul className="roll grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.partners.map((one) => <li key={one._id} className="block-card grid gap-1 p-5"><h3 className="text-xl">{one.name}</h3><p className={one.onDuty ? 'font-semibold text-leaf' : 'text-soft'}>{one.onDuty ? 'On duty' : 'Off duty'}{one.carrying > 0 && `, bringing ${plural(one.carrying, 'order')}`}</p>{one.numRatings > 0 && <Stars rating={one.rating} count={one.numRatings} />}{one.phone && <a className="link inline-flex items-center gap-1.5" href={`tel:${one.phone}`}><Phone size={16} aria-hidden="true" /> {one.phone}</a>}</li>)}</ul>
                ))}
              </div>
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}
