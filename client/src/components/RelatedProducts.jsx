import { useApi } from '../lib/hooks';
import { serviceById } from '../lib/services';
import ProductRow from './ProductRow';

/** From the same category first, then from the same shop. */
export default function RelatedProducts({ product }) {
  const { serviceType, category, _id } = product;
  const near = useApi('/products', { serviceType, category, limit: 9 });
  const wide = useApi('/products', { serviceType, limit: 12 });
  if (!near.data || !wide.data) return null;
  const items = [...new Map([...near.data.products, ...wide.data.products].map((p) => [p._id, p])).values()].filter((p) => p._id !== _id).slice(0, 8);
  const service = serviceById(serviceType);
  return <ProductRow compact title={`More from ${service.name.toLowerCase()}`} products={items} more={['See everything', service.path]} />;
}
