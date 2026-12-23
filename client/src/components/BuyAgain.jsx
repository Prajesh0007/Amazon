import { useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import ProductRow from './ProductRow';

/** Things this person really ordered before, most recent first. */
export default function BuyAgain({ serviceType }) {
  const user = useAuthStore((state) => state.user);
  const { data } = useApi(user ? '/orders/bought' : null);
  const items = data?.filter((product) => !serviceType || product.serviceType === serviceType);
  if (!user || !items?.length) return null;
  return <ProductRow compact title="Buy again" products={items} more={['See your orders', '/orders']} />;
}
