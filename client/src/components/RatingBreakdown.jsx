import { plural } from '../lib/format';
import { Stars } from './ui';

/** Counts from the real reviews, five stars first. */
export default function RatingBreakdown({ breakdown, total }) {
  const average = total ? [5, 4, 3, 2, 1].reduce((sum, star) => sum + star * breakdown[star], 0) / total : 0;
  return (
    <div>
      <p className="mb-3 text-xl"><Stars rating={average} count={total} /></p>
      <ul className="grid gap-1.5">
        {[5, 4, 3, 2, 1].map((star) => (
          <li key={star} className="grid grid-cols-[3.6rem_1fr_2rem] items-center gap-2.5" aria-label={`${plural(breakdown[star], 'review')} with ${plural(star, 'star')}`}>
            <span className="text-soft">{plural(star, 'star')}</span>
            <span className="h-2.5 overflow-hidden rounded-[4px] bg-line"><span className="block h-full rounded-[4px] bg-taxi" style={{ width: total ? `${(breakdown[star] / total) * 100}%` : 0 }} /></span>
            <span className="tabular-nums">{breakdown[star]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
