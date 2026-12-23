import { useApi, useNow } from '../lib/hooks';
import ProductRow from './ProductRow';

/** Items that are cheaper until midnight. The server picks a new handful every day. */
export default function Deals({ serviceType }) {
  const now = useNow();
  const { data } = useApi('/products', { deal: 1, limit: 12, ...(serviceType && { serviceType }) });
  const ends = data?.products[0]?.dealEnds;
  if (!ends) return null;
  const minutes = Math.max(0, Math.floor((Date.parse(ends) - now) / 60_000));
  return <ProductRow title="Today's deals" text={`15% off until midnight. ${Math.floor(minutes / 60)} h ${minutes % 60} min left.`} products={data.products} />;
}
