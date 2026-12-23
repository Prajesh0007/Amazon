import { useLocation } from 'react-router-dom';
import useAppStore, { isDemo } from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import { Button, Notice } from './ui';

/** Shows its children to signed-in people, and everyone else what to do instead. */
export default function SignInGate({ action, children }) {
  const { user, ready } = useAuthStore();
  const demo = useAppStore(isDemo);
  const location = useLocation();
  if (demo) return <Notice>This is a preview with sample items, so you cannot {action} yet.</Notice>;
  if (!ready) return null;
  if (!user) return <Button variant="primary" to="/login" state={{ from: location.pathname + location.search }}>Sign in to {action}</Button>;
  return children;
}
