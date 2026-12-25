import { TrendingDown, TrendingUp } from 'lucide-react';

/** Why something costs more, or less, than usual right now. */
export default function Rush({ rush, className = '' }) {
  if (!rush) return null;
  const Icon = rush.percent > 0 ? TrendingUp : TrendingDown;
  return <p className={`flex items-center gap-1.5 text-base ${rush.percent > 0 ? 'text-soft' : 'text-leaf'} ${className}`}><Icon size={17} className="flex-none" aria-hidden="true" /><span>{rush.percent > 0 ? `${rush.percent}% more right now` : `${-rush.percent}% less right now`}. {rush.why}.</span></p>;
}
