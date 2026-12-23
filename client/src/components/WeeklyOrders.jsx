import api from '../api/apiClient';
import { shortDay } from '../lib/format';
import { useAction, useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { Button, Notice } from './ui';

/** Groceries that order themselves every week. */
export default function WeeklyOrders() {
  const user = useAuthStore((state) => state.user);
  const { data, setData } = useApi(user ? '/repeats' : null);
  const stop = useAction(async (id) => setData((await api.delete(`/repeats/${id}`)).data));
  if (!user || !data?.length) return null;
  return (
    <section className="wrap mt-8">
      <h2 className="mb-3 text-3xl">Every week</h2>
      <ul className="roll grid gap-3 md:grid-cols-3">
        {data.map((repeat) => (
          <li key={repeat._id} className="block-card flex flex-col gap-3 p-4">
            <p className="text-xl">Next on {shortDay(`${repeat.nextOn}T12:00:00+05:30`)}</p>
            <p className="text-soft">{repeat.items.map(({ product, qty }) => `${qty} × ${product?.name.split(',')[0] || 'an item no longer sold'}`).join(', ')}</p>
            <Button small className="mt-auto self-start" busy={stop.busy} onClick={() => stop.run(repeat._id)}>Stop it</Button>
          </li>
        ))}
      </ul>
      {stop.error && <Notice tone="error" className="mt-3">{stop.error}</Notice>}
    </section>
  );
}
