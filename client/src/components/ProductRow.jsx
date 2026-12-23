import { Link } from './Link';
import { useApi } from '../lib/hooks';
import ProductCard from './ProductCard';
import { Skeleton } from './ui';

/** A titled row of products. Loads its own items, or shows the ones it is given. */
export default function ProductRow({ title, text, params, products, more, compact }) {
  const { data, error } = useApi(products ? null : '/products', params);
  const items = products || data?.products;
  if (error || items?.length === 0) return null;
  return (
    <section className="wrap mt-20">
      <div className="arrive mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-4xl">{title}</h2>
          {text && <p className="mt-1 text-soft">{text}</p>}
        </div>
        {more && <Link to={more[1]} className="link">{more[0]}</Link>}
      </div>
      <div className="scroll-row reel -mx-1 !gap-4 px-1 !py-3">
        {items
          ? items.map((product, i) => <div key={product._id} className={compact ? 'w-56' : 'w-68'}><ProductCard product={product} compact={compact} place={i} /></div>)
          : Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className={`h-76 ${compact ? 'w-56' : 'w-68'}`} />)}
      </div>
    </section>
  );
}
