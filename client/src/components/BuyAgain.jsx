import { useApi } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import ProductRow from './ProductRow';

/** Things this person really ordered before, most recent first. */
export default function BuyAgain() {
  const user = useAuthStore((state) => state.user);
  const { data } = useApi(user ? '/orders/myorders' : null);
  if (!user || !data) return null;
  const bought = new Map();
  data
    .filter((order) => order.status !== 'Cancelled')
    .flatMap((order) => order.orderItems)
    .forEach((line) => {
      if (!bought.has(line.product)) bought.set(line.product, { _id: line.product, name: line.name, price: line.price, images: [line.image], serviceType: line.serviceType });
    });
  if (!bought.size) return null;
  return <ProductRow compact title="Buy again" products={[...bought.values()].slice(0, 10)} more={['See your orders', '/orders']} />;
}
