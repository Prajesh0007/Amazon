import { useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import ProductRow from './ProductRow';

/** Things this person really ordered before, most recent first. */
export default function BuyAgain() {
  const user = useAuthStore((state) => state.user);
  const { data } = useApi(user ? '/orders/bought' : null);
  if (!user || !data?.length) return null;
  return <ProductRow compact title="Buy again" products={data} more={['See your orders', '/orders']} />;
}
