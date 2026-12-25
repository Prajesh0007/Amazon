import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { Button } from './ui';

/** Lets an admin take a review or a question off the site. */
export default function RemoveButton({ path, what, onDone }) {
  const admin = useAuthStore((state) => state.user?.role === 'admin');
  const remove = useAction(async () => {
    await api.delete(`/admin/${path}`);
    onDone();
  });
  if (!admin) return null;
  return <Button small hold busy={remove.busy} onClick={remove.run}>{remove.error || `Remove this ${what}`}</Button>;
}
