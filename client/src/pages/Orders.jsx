import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import { Button, Dialog, Empty, Loading, Notice, PageHead, Photo, Status, Tabs } from '../components/ui';
import { day, dayAndTime, inr, photoAt, plural } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';

const OrderRow = ({ order }) => (
  <li className="block-card block-lift relative h-full p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Status value={order.status} />
      <p className="text-soft">{day(order.createdAt)}</p>
    </div>
    <div className="mt-3 flex items-center gap-4">
      <div className={`flex flex-none -space-x-4 ${order.orderItems.length > 2 ? 'max-sm:pr-4' : ''}`}>{order.orderItems.slice(0, 4).map((line, i) => <Photo key={line.product} src={photoAt(line.image, 140)} className={`size-14 flex-none rounded-[10px] border-2 border-paper sm:size-16 ${i > 1 ? 'hidden sm:block' : ''}`} />)}</div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xl"><Link to={`/orders/${order._id}`} className="after:absolute after:inset-0">{order.orderItems[0].name}</Link></h2>
        <p className="text-soft">{order.orderItems.length > 1 ? `and ${plural(order.orderItems.length - 1, 'other item')}` : plural(order.orderItems[0].qty, 'piece')}</p>
      </div>
      <p className="font-semibold text-xl tabular-nums">{inr(order.totalPrice)}</p>
    </div>
  </li>
);

const facts = (b) => {
  if (b.bookingType === 'Stay') return `${day(b.dates.checkIn)} to ${day(b.dates.checkOut)}, ${plural(b.nights, 'night')}, ${plural(b.guests, 'guest')}`;
  if (b.bookingType === 'Ride') return `${b.pickupLocation.address} to ${b.dropLocation.address}, ${b.distanceKm} km`;
  return `${dayAndTime(b.scheduledFor)}, ${b.address}`;
};
const canCancel = (b) => ['Pending', 'Confirmed'].includes(b.status) && (b.bookingType !== 'Stay' || new Date(b.dates.checkIn) > new Date());
const HUE = { Stay: 'Stay', Ride: 'Ride', HomeService: 'HomeService' };

function BookingRow({ booking, onCancel }) {
  return (
    <li data-hue={HUE[booking.bookingType]} className="block-card flex flex-wrap gap-4 p-4 sm:p-5">
      <Photo src={photoAt(booking.image, 240)} className="size-20 flex-none rounded-[10px] sm:size-24" />
      <div className="min-w-0 flex-1 basis-56">
        <Status value={booking.status} />
        <h2 className="mt-0.5 text-xl">{booking.serviceName}</h2>
        <p className="text-soft">{facts(booking)}</p>
        {booking.captain && <p className="mt-1">With <strong>{booking.captain.name}</strong>{booking.captain.phone && `, ${booking.captain.phone}`}</p>}
      </div>
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
        <p className="font-semibold text-xl tabular-nums">{inr(booking.totalPrice)}</p>
        {canCancel(booking) && <Button small onClick={() => onCancel(booking)}>Cancel</Button>}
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
      <div className="mt-5 flex flex-wrap gap-3"><Button variant="danger" busy={cancel.busy} onClick={cancel.run}>Cancel booking</Button><Button onClick={onClose}>Keep it</Button></div>
    </Dialog>
  );
}

export default function Orders() {
  useTitle('Orders and bookings');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'bookings' ? 'bookings' : 'orders';
  const orders = useApi('/orders/myorders');
  const bookings = useApi('/bookings');
  const [cancelling, setCancelling] = useState(null);
  const { data, error, reload } = tab === 'orders' ? orders : bookings;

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
        {data && tab === 'bookings' && data.map((booking) => <BookingRow key={booking._id} booking={booking} onCancel={setCancelling} />)}
      </ul>
      {cancelling && <CancelBooking booking={cancelling} onClose={() => setCancelling(null)} onDone={bookings.reload} />}
    </div>
  );
}
