import { useState } from 'react';
import LiveMap from '../components/LiveMap';
import StayChat from '../components/StayChat';
import { useSearchParams } from 'react-router-dom';
import { Link } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Field, Button, Dialog, Empty, Loading, Notice, PageHead, Photo, StarPicker, Status, Tabs } from '../components/ui';
import VisitForm from '../components/VisitForm';
import VisitSlots from '../components/VisitSlots';
import { clock, day, dayAndTime, inr, photoAt, plural } from '../lib/format';
import { useInterval, useAction, useApi, useTitle } from '../lib/hooks';

const OrderRow = ({ order }) => (
  <li className="block-card block-lift relative h-full p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Status value={order.status} />
      <p className="text-soft">{day(order.createdAt)}</p>
    </div>
    <div className="mt-3 flex items-center gap-4">
      <div className={`flex flex-none -space-x-4 ${order.orderItems.length > 2 ? 'max-sm:pr-4' : ''}`}>{order.orderItems.slice(0, 4).map((line, i) => <Photo key={line.product + line.choice} src={photoAt(line.image, 140)} className={`size-14 flex-none rounded-[10px] border-2 border-paper sm:size-16 ${i > 1 ? 'hidden sm:block' : ''}`} />)}</div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xl"><Link to={`/orders/${order._id}`} className="after:absolute after:inset-0">{order.orderItems[0].name}</Link></h2>
        <p className="text-soft">{order.orderItems.length > 1 ? `and ${plural(order.orderItems.length - 1, 'other item')}` : plural(order.orderItems[0].qty, 'piece')}</p>
      </div>
      <p className="font-semibold text-xl tabular-nums">{inr(order.totalPrice)}</p>
    </div>
  </li>
);

const facts = (b) => {
  if (b.bookingType === 'Stay') return `${day(b.dates.checkIn)} to ${day(b.dates.checkOut)}, ${plural(b.nights, 'night')}, ${plural(b.guests, 'guest')}${b.status === 'Confirmed' && b.cancelBy ? `. ${canCancel(b) ? `Cancel free until ${dayAndTime(b.cancelBy)}` : 'It can no longer be cancelled'}` : ''}`;
  if (b.rentHours) return `${b.later ? `${dayAndTime(b.scheduledFor)}, ` : ''}${plural(b.rentHours, 'hour')} from ${b.pickupLocation.address}`;
  if (b.bookingType === 'Ride') return `${b.later ? `${dayAndTime(b.scheduledFor)}, ` : ''}${b.pickupLocation.address} to ${b.dropLocation.address}, ${b.distanceKm} km${b.stops?.length ? `. Stops at ${b.stops.map((stop) => stop.address).join(' and ')}` : ''}`;
  return `${dayAndTime(b.scheduledFor)}, ${b.address}`;
};
/** Ten minutes after someone set off, a customer no longer has to wait for them. */
const waitedLong = (b) => b.status === 'Arriving' && Date.now() - Date.parse(b.statusHistory.at(-1).at) > 10 * 60_000;
const canCancel = (b) => (['Pending', 'Confirmed'].includes(b.status) || waitedLong(b)) && (b.bookingType !== 'Stay' || new Date(b.cancelBy || b.dates.checkIn) > new Date());
const guaranteeEnds = (b) => Date.parse(b.completedAt) + b.guaranteeDays * 86_400_000;
const canRedo = (b) => b.status === 'Completed' && b.guaranteeDays > 0 && !b.redoOf && guaranteeEnds(b) > Date.now();
const HUE = { Stay: 'Stay', Ride: 'Ride', HomeService: 'HomeService' };

/** Something the worker wants to add to the bill. */
function Extra({ booking, extra, onDone }) {
  const answer = useAction(async (agree) => {
    await api.post(`/bookings/${booking._id}/extras/${extra._id}`, { agree });
    onDone();
  });
  if (extra.state !== 'asked') return <p className="mt-1 text-soft">{extra.what}, {inr(extra.price)}: {extra.state === 'agreed' ? 'added' : 'you said no'}</p>;
  return (
    <Notice className="mt-2">
      <p>May they add {inr(extra.price)} for {extra.what}?</p>
      <p className="text-soft">{extra.listed ? 'This is on the price list.' : 'This is not on the price list, so ask what it is for.'}</p>
      <div className="mt-2 flex gap-2"><Button small variant="primary" busy={answer.busy} onClick={() => answer.run(true)}>Yes, add it</Button><Button small busy={answer.busy} onClick={() => answer.run(false)}>No</Button></div>
      {answer.error && <p className="mt-2">{answer.error}</p>}
    </Notice>
  );
}

function BookingRow({ booking, onAct, onChange }) {
  return (
    <li data-hue={HUE[booking.bookingType]} className="block-card flex flex-wrap gap-4 p-4 sm:p-5">
      <Photo src={photoAt(booking.image, 240)} className="size-20 flex-none rounded-[10px] sm:size-24" />
      <div className="min-w-0 flex-1 basis-56">
        <Status value={booking.status} />
        <h2 className="mt-0.5 text-xl">{booking.serviceName}</h2>
        <p className="text-soft">{facts(booking)}</p>
        {booking.captain && <p className="mt-1">With <strong>{booking.captain.name}</strong>{booking.captain.numRatings > 0 && `, rated ${booking.captain.rating.toFixed(1)}`}{booking.captain.phone && `, ${booking.captain.phone}`}</p>}
        {booking.rating && <p className="mt-1 text-soft">You gave {booking.rating} of 5</p>}
        {booking.bookingType === 'Stay' && booking.pin && booking.helper && !booking.helperDone && booking.status === 'Confirmed' && <p className="mt-1">Someone meets you there with the keys. Tell them this PIN: <strong className="tracking-[0.18em] tabular-nums">{booking.pin}</strong></p>}
        {booking.bookingType === 'HomeService' && booking.pin && ['Confirmed', 'Arriving'].includes(booking.status) && <p className="mt-1">Tell them this PIN when they are at your door: <strong className="tracking-[0.18em] tabular-nums">{booking.pin}</strong></p>}
        {booking.redoOf && <p className="mt-1 font-semibold text-leaf">Free visit under the guarantee</p>}
        {canRedo(booking) && <p className="mt-1 text-soft">Guaranteed until {day(guaranteeEnds(booking))}</p>}
        {booking.bookingType === 'HomeService' && booking.status === 'Arriving' && <div className="mt-3"><LiveMap to={booking.at && { ...booking.at, address: booking.address }} car={booking.captainAt} who={booking.captain?.name.split(' ')[0] || 'Your captain'} waiting="They are on the way, and appear here once they share where they are." /></div>}
        {booking.bookingType === 'Ride' && ['Arriving', 'In-Progress'].includes(booking.status) && <Button small className="mt-3" to="/ride-hub">Follow on the map</Button>}
        {booking.extras?.map((extra) => <Extra key={extra._id} booking={booking} extra={extra} onDone={onChange} />)}
        {booking.arrival && <details className="mt-2"><summary className="font-semibold">Before you arrive</summary><p className="mt-1">Check in from {clock(booking.arrival.checkInHour ?? 14)}.</p>{booking.arrival.directions && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{booking.arrival.directions}</p>}{booking.arrival.rules && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{booking.arrival.rules}</p>}</details>}
      </div>
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
        <p className="font-semibold text-xl tabular-nums">{inr(booking.totalPrice)}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {booking.bookingType === 'HomeService' && canCancel(booking) && <Button small onClick={() => onAct({ booking, Act: MoveVisit })}>Change time</Button>}
          {booking.status === 'Completed' && booking.captain && !booking.rating && <Button small variant="primary" onClick={() => onAct({ booking, Act: RateBooking })}>Rate it</Button>}
          {booking.bookingType === 'HomeService' && booking.status === 'Completed' && booking.captain && <Button small onClick={() => onAct({ booking, Act: BookAgain })}>Book {booking.captain.name.split(' ')[0]} again</Button>}
          {booking.hasHost && <Button small onClick={() => onAct({ booking, Act: StayChat })}>Message the host</Button>}
          {canRedo(booking) && <Button small onClick={() => onAct({ booking, Act: RedoVisit })}>It broke again</Button>}
          {booking.status === 'Missed' && !booking.redoOf && <Button small variant="primary" to={booking.bookingType === 'Ride' ? '/ride-hub' : `/product/${booking.service}#book`}>Book again</Button>}
          {canCancel(booking) && <Button small onClick={() => onAct({ booking, Act: CancelBooking })}>Cancel</Button>}
        </div>
      </div>
    </li>
  );
}

function CancelBooking({ booking, onClose, onDone }) {
  const cancel = useAction(async () => {
    await api.post(`/bookings/${booking._id}/cancel`);
    toast('Booking cancelled');
    onDone();
    onClose();
  });
  return (
    <Dialog title={`Cancel ${booking.serviceName}?`} onClose={onClose}>
      <p>{facts(booking)}. There is no charge.</p>
      {cancel.error && <Notice tone="error" className="mt-3">{cancel.error}</Notice>}
      <div className="mt-5 flex flex-wrap gap-3"><Button hold variant="danger" busy={cancel.busy} onClick={cancel.run}>Cancel booking</Button><Button onClick={onClose}>Keep it</Button></div>
    </Dialog>
  );
}

function MoveVisit({ booking, onClose, onDone }) {
  const [time, setTime] = useState(null);
  const move = useAction(async () => {
    await api.patch(`/bookings/${booking._id}/time`, { scheduledFor: time.toISOString() });
    toast.success('Your visit has a new time');
    onDone();
    onClose();
  });
  return (
    <Dialog title={`Move ${booking.serviceName}`} onClose={onClose}>
      <div className="grid gap-4">
        <p>It is booked for {dayAndTime(booking.scheduledFor)}.{booking.captain && ` ${booking.captain.name} may not be free then, so we will ask everyone again.`}</p>
        <VisitSlots onChange={setTime} />
        {move.error && <Notice tone="error">{move.error}</Notice>}
        <Button variant="primary" busy={move.busy} disabled={!time} onClick={move.run}>{time ? `Move it to ${dayAndTime(time)}` : 'Choose a time'}</Button>
      </div>
    </Dialog>
  );
}

function RedoVisit({ booking, onClose, onDone }) {
  const [time, setTime] = useState(null);
  const [problem, setProblem] = useState('');
  const ask = useAction(async () => {
    await api.post(`/bookings/${booking._id}/redo`, { scheduledFor: time.toISOString(), problem });
    toast.success('Visit booked');
    onDone();
    onClose();
  });
  return (
    <Dialog title="A free visit" onClose={onClose}>
      <div className="grid gap-4">
        <p>{booking.serviceName} is guaranteed until {day(guaranteeEnds(booking))}. The same person comes back once, for nothing.</p>
        <VisitSlots onChange={setTime} />
        <Field label="What went wrong?" maxLength={300} value={problem} onChange={(event) => setProblem(event.target.value)} />
        {ask.error && <Notice tone="error">{ask.error}</Notice>}
        <Button hold variant="primary" busy={ask.busy} disabled={!time || problem.trim().length < 5} onClick={ask.run}>Book the free visit</Button>
      </div>
    </Dialog>
  );
}

function BookAgain({ booking, onClose, onDone }) {
  return (
    <Dialog title={booking.serviceName} onClose={onClose}>
      <p className="mb-4">We ask {booking.captain.name} first. If they do not answer within two hours, others can take it.</p>
      <VisitForm service={{ _id: booking.service, price: booking.totalPrice }} again={booking._id} onDone={() => { onDone(); onClose(); }} />
    </Dialog>
  );
}

function RateBooking({ booking, onClose, onDone }) {
  const [stars, setStars] = useState(0);
  const rate = useAction(async () => {
    await api.post(`/bookings/${booking._id}/rating`, { stars });
    toast.success('Thank you');
    onDone();
    onClose();
  });
  return (
    <Dialog title={`How was ${booking.captain.name}?`} onClose={onClose}>
      <StarPicker value={stars} onChange={setStars} />
      {rate.error && <Notice tone="error" className="mt-3">{rate.error}</Notice>}
      <Button variant="primary" className="mt-5" busy={rate.busy} disabled={!stars} onClick={rate.run}>Send rating</Button>
    </Dialog>
  );
}

export default function Orders() {
  useTitle('Orders and bookings');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'bookings' ? 'bookings' : 'orders';
  const orders = useApi('/orders/myorders');
  const bookings = useApi('/bookings');
  const [acting, setActing] = useState(null); // { booking, Act }, where Act is the dialog to show
  const { data, error, reload } = tab === 'orders' ? orders : bookings;
  useInterval(bookings.reload, tab === 'bookings' && bookings.data?.some((b) => ['Arriving', 'In-Progress'].includes(b.status)) ? 5000 : null);

  return (
    <div className="wrap max-w-5xl py-8">
      <PageHead title="Orders and bookings" scene={tab === 'orders' ? { scene: 'parcel' } : { scene: 'vehicle', id: 'Taxi' }}>Everything on its way to you, and everything that has arrived.</PageHead>
      <Tabs label="Show" value={tab} onChange={(value) => setParams(value === 'orders' ? {} : { tab: value }, { replace: true, preventScrollReset: true })} tabs={[['orders', 'Orders', orders.data?.length], ['bookings', 'Bookings', bookings.data?.length]]} />
      {error && <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>}
      {!data && !error && <Loading />}
      {data?.length === 0 && (tab === 'orders'
        ? <Empty title="No orders yet" action={<Button variant="primary" to="/shopping-hub">Go shopping</Button>}>Anything you buy, eat or restock will be listed here.</Empty>
        : <Empty title="No bookings yet" action={<div className="flex flex-wrap gap-3"><Button variant="primary" to="/stay-hub">Find a stay</Button><Button to="/ride-hub">Book a ride</Button></div>}>Stays, rides and home visits will be listed here.</Empty>)}
      <ul key={tab} className="turn-over roll grid gap-4">
        {data && tab === 'orders' && data.map((order) => <OrderRow key={order._id} order={order} />)}
        {data && tab === 'bookings' && data.map((booking) => <BookingRow key={booking._id} booking={booking} onAct={setActing} onChange={reload} />)}
      </ul>
      {acting && <acting.Act booking={acting.booking} onClose={() => setActing(null)} onDone={bookings.reload} />}
    </div>
  );
}
