import { inr } from '../lib/format';
import { useApi } from '../lib/hooks';

/** What parts cost for this kind of job. A worker cannot ask more for these. */
export default function PartPrices({ skill }) {
  const { data } = useApi('/bookings/parts', { skill });
  if (!data?.length) return null;
  return (
    <details className="block-card px-5 py-3">
      <summary className="font-semibold">Prices of common parts</summary>
      <dl className="mt-2 divide-y">{data.map(({ name, price }) => <div key={name} className="flex justify-between gap-4 py-1.5"><dt>{name}</dt><dd className="tabular-nums">{inr(price)}</dd></div>)}</dl>
      <p className="mt-2 text-soft">Fitted. Nothing is added to your bill until you say yes.</p>
    </details>
  );
}
