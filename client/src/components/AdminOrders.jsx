import { useState } from 'react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import { downloadCsv } from '../lib/csv';
import { day, dayAndTime, inr, shortId } from '../lib/format';
import { useApi, useInterval } from '../lib/hooks';
import AssignPartner from './AssignPartner';
import ShareWhere from './ShareWhere';
import { Button, Empty, Loading, Notice, Pager, Status } from './ui';

const STATUSES = ['Placed', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled', 'Returned'];
const FLOW = { Placed: ['Packed', 'Cancelled'], Packed: ['Out for delivery', 'Cancelled'], 'Out for delivery': ['Delivered'], Delivered: [], Cancelled: [], Returned: [] };
const Problem = ({ api: { error, reload } }) => <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>;

/** Every order, newest first. With `service` only those with something from that shop. */
export default function AdminOrders({ onChange, service }) {
  const [filter, setFilter] = useState({ status: '', page: 1 });
  const list = useApi('/orders', { page: filter.page, ...(service && { service }), ...(filter.status && { status: filter.status }) });
  const [busy, setBusy] = useState(null);
  const [giving, setGiving] = useState(null);
  useInterval(list.reload, 10_000);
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
  const accept = (order) => api.post(`/orders/${order._id}/accept`, { minutes: 20 }).then(() => toast.success('Accepted'), (error) => toast.error(messageFrom(error))).then(list.reload);
  return (
    <>
      {giving && <AssignPartner path="orders" id={giving._id} service={giving.orderItems[0].serviceType} onClose={() => setGiving(null)} onDone={list.reload} />}
      <div className="scroll-row mb-4" role="group" aria-label="Status">{['', ...STATUSES].map((status) => <button key={status} type="button" className="chip" aria-pressed={filter.status === status} onClick={() => setFilter({ status, page: 1 })}>{status || 'Every status'}</button>)}</div>
      {list.error && <Problem api={list} />}
      {!list.data && !list.error && <Loading />}
      {list.data?.orders.length === 0 && <Empty title="No orders here">Choose another status to see more.</Empty>}
      <ul className="roll grid gap-3">
        {list.data?.orders.map((order) => (
          <li key={order._id} className="block-card flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
            <div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{shortId(order._id)}, {order.user?.name || 'Deleted account'}</p><p className="truncate text-soft">{order.orderItems.filter((line) => !line.gone).map((line) => `${line.qty} × ${line.name}`).join(', ')}</p><p className="text-soft">{dayAndTime(order.createdAt)}, {order.shippingAddress.city}</p>{order.status === 'Out for delivery' && <><p className="wrap-anywhere">{order.shippingAddress.address}, {order.shippingAddress.postalCode}{order.phone && <>, <a className="link" href={`tel:${order.phone}`}>{order.phone}</a></>}{order.shippingAddress.at?.lat && <>, <a className="link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${order.shippingAddress.at.lat}&mlon=${order.shippingAddress.at.lng}#map=16/${order.shippingAddress.at.lat}/${order.shippingAddress.at.lng}`}>on the map</a></>}</p><ShareWhere path={`/orders/${order._id}/location`} who="the customer" /></>}{order.giftPrice > 0 && <p className="font-semibold">Gift: wrap it and leave the prices out.{order.gift?.message && ` Card: “${order.gift.message}”`}</p>}</div>
            <Status value={order.status} />
            {order.courier && <p className="text-soft">With {order.courier.name}</p>}
            {['Placed', 'Packed'].includes(order.status) && <Button small variant={order.courier ? 'plain' : 'primary'} onClick={() => setGiving(order)}>{order.courier ? 'Change partner' : 'Assign partner'}</Button>}
            {order.status === 'Placed' && !order.acceptedAt && order.orderItems.some((line) => line.serviceType === 'Food') && <Button small disabled={busy === order._id} onClick={() => accept(order)}>Accept for the kitchen</Button>}
            <p className="font-semibold text-lg tabular-nums">{inr(order.totalPrice)}</p>
            <div className="flex gap-2">{FLOW[order.status].map((status) => <Button key={status} small disabled={busy === order._id} hold={['Cancelled', 'Delivered'].includes(status)} onClick={() => change(order, 'status', { status }, status.toLowerCase())}>{status === 'Cancelled' ? 'Cancel' : status}<span className="sr-only"> order {shortId(order._id)}</span></Button>)}</div>
            {order.returnRequest?.status === 'asked' && <div className="flex w-full flex-wrap items-center gap-3 border-t pt-3"><p className="min-w-0 flex-1 basis-60"><strong>Return asked:</strong> {order.returnRequest.reason}</p><Button small variant="primary" disabled={busy === order._id} onClick={() => change(order, 'return', { accept: true }, 'return accepted')}>Accept return</Button><Button small disabled={busy === order._id} onClick={() => change(order, 'return', { accept: false }, 'return declined')}>Decline</Button></div>}
          </li>
        ))}
      </ul>
      {list.data?.orders.length > 0 && <Button small className="mt-4" onClick={() => downloadCsv('orders.csv', [['Order', 'Date', 'Status', 'Customer', 'City', 'Items', 'Discount', 'Total'], ...list.data.orders.map((order) => [shortId(order._id), day(order.createdAt), order.status, order.user?.name, order.shippingAddress.city, order.orderItems.filter((line) => !line.gone).map((line) => `${line.qty} x ${line.name}`).join('; '), order.discount, order.totalPrice])])}>Download this page as a spreadsheet</Button>}
      {list.data && <Pager page={list.data.page} pages={list.data.pages} onPage={(page) => setFilter({ ...filter, page })} />}
    </>
  );
}
