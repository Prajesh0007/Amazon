import ProductCard from './ProductCard';
import SkeletonLoader from './SkeletonLoader';
import { Button, Empty, Notice } from './ui';

/** Every list of products goes through here, so loading, errors and "nothing found" always have an answer. */
export default function ProductGrid({ data, loading, error, onRetry, onClear, compact }) {
  if (error) {
    return (
      <Notice tone="error">
        <p>{error}</p>
        <Button small className="mt-2" onClick={onRetry}>Try again</Button>
      </Notice>
    );
  }
  if (!data) return <SkeletonLoader />;
  if (data.products.length === 0) {
    return (
      <Empty title="Nothing matches those filters" action={onClear && <Button variant="primary" onClick={onClear}>Clear filters</Button>}>
        Try a shorter word, a higher price, or a different category.
      </Empty>
    );
  }
  return (
    <div className={`grid-cards roll transition-opacity ${loading ? 'opacity-50' : ''}`} aria-busy={loading}>
      {data.products.map((product, i) => <div key={product._id}><ProductCard product={product} compact={compact} place={i} /></div>)}
    </div>
  );
}
