import { Link } from '../components/Link';
import BuyAgain from '../components/BuyAgain';
import { BarList, Figures } from '../components/charts';
import RecentlyViewed from '../components/RecentlyViewed';
import Refills from '../components/Refills';
import { Empty, Loading, Notice, PageHead, Status, Button } from '../components/ui';
import { day, inr } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';
import { serviceById } from '../lib/services';
import useAuthStore from '../store/useAuthStore';
import useProductStore from '../store/useProductStore';

const ACTIVE = ['Placed', 'Packed', 'Out for delivery', 'Pending', 'Confirmed', 'Arriving', 'In-Progress'];

/** A summary of what this person really did, added up from their own orders and bookings. */
export default function ConsumerHub() {
  useTitle('Your activity');
  const user = useAuthStore((state) => state.user);
  const saved = useProductStore((state) => state.saved.length);
  const orders = useApi('/orders/myorders');
  const bookings = useApi('/bookings');
  const error = orders.error || bookings.error;
  if (error) return <div className="wrap py-8"><Notice tone="error">{error}</Notice></div>;
  if (!orders.data || !bookings.data) return <Loading />;

  // Only what is paid or will be: not what was cancelled, returned, or never taken.
  const counts = ({ status }) => !['Cancelled', 'Returned', 'Missed'].includes(status);
  const goods = orders.data.filter(counts);
  const booked = bookings.data.filter(counts);
  const spent = {};
  goods.flatMap((order) => order.orderItems.filter((line) => !line.gone)).forEach((line) => { spent[line.serviceType] = (spent[line.serviceType] || 0) + line.price * line.qty; });
  booked.forEach((booking) => { spent[booking.bookingType] = (spent[booking.bookingType] || 0) + booking.totalPrice; });
  const rows = Object.entries(spent).map(([id, value]) => ({ name: serviceById(id)?.name || id, value })).sort((a, b) => b.value - a.value);
  const now = [
    ...goods.map((order) => ({ id: order._id, to: `/orders/${order._id}`, name: order.orderItems[0].name, status: order.status, at: order.createdAt })),
    ...booked.map((booking) => ({ id: booking._id, to: '/orders?tab=bookings', name: booking.serviceName, status: booking.status, at: booking.createdAt })),
  ].filter((item) => ACTIVE.includes(item.status)).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
  const total = [...goods, ...booked].reduce((sum, item) => sum + item.totalPrice, 0);

  return (
    <div className="py-8">
      <div className="wrap">
        <PageHead title={`Hello, ${user.name.split(' ')[0]}`} scene={{ scene: 'door' }}>Everything you have done in the seven shops.</PageHead>
        {total === 0 && !orders.data.length && !bookings.data.length ? (
          <Empty title="Nothing here yet" action={<Button variant="primary" to="/">Go to the town</Button>}>Your spending and anything in progress will show up here after your first order or booking.</Empty>
        ) : (
          <div className="arrives grid gap-6">
            <Figures items={[{ name: 'Spent in total', value: total, money: true }, { name: 'Orders', value: goods.length }, { name: 'Bookings', value: booked.length }, { name: 'Town points', value: user.points || 0, note: `Worth ${inr(user.points || 0)}, ${saved} saved items` }]} />
            <div className="grid items-start gap-6 md:grid-cols-2">
              <section className="block-card p-5">
                <h2 className="mb-3 text-2xl">Happening now</h2>
                {now.length === 0 && <p className="text-soft">Nothing is on its way.</p>}
                <ul>{now.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 border-b py-3 last:border-0"><span><Link to={item.to} className="font-semibold hover:underline">{item.name}</Link> <span className="block text-soft">{day(item.at)}</span></span><Status value={item.status} /></li>)}</ul>
              </section>
              <BarList title="Where your money went" rows={rows} empty={`You have spent ${inr(0)} so far.`} />
            </div>
          </div>
        )}
      </div>
      <Refills />
      <BuyAgain />
      <RecentlyViewed />
    </div>
  );
}
