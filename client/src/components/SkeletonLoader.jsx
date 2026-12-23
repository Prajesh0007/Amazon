import { Skeleton } from './ui';

export default function SkeletonLoader({ count = 8 }) {
  return (
    <div className="grid-cards" role="status" aria-label="Loading items">
      {Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-80" />)}
    </div>
  );
}
