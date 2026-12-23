import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { useGo } from './Link';
import { Button, Notice } from './ui';

/** Starts an order friends can add to. */
export default function StartGroup() {
  const user = useAuthStore((state) => state.user);
  const go = useGo();
  const start = useAction(async () => go(`/group/${(await api.post('/groups')).data.code}`));
  if (!user) return null;
  return (
    <section className="wrap mt-8">
      <div className="block-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div><h2 className="text-2xl">Eating together?</h2><p className="text-soft">Send friends a link. Everyone picks their own dishes, and it comes as one order.</p></div>
        <Button busy={start.busy} onClick={start.run}>Start a group order</Button>
        {start.error && <Notice tone="error">{start.error}</Notice>}
      </div>
    </section>
  );
}
