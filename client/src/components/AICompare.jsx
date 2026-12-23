import { useState } from 'react';
import { Check } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { Field, Notice, Skeleton } from './ui';

/** Two products from the same shop side by side, using only what the catalogue says about them. */
export default function AICompare({ product }) {
  const [other, setOther] = useState('');
  const choices = useApi('/products', { serviceType: product.serviceType, category: product.category, limit: 24 });
  const { data, error, loading } = useApi(other ? '/products/compare' : null, { a: product._id, b: other });
  const options = choices.data?.products.filter((p) => p._id !== product._id) || [];
  if (!options.length) return null;
  const Cell = ({ text, better }) => (
    <td className="px-4 py-2.5 align-top">
      <span className={`inline-flex items-start gap-1.5 ${better ? 'font-bold' : ''}`}>{text}{better && <><Check size={18} strokeWidth={3} className="mt-1 text-leaf" aria-hidden="true" /><span className="sr-only">better</span></>}</span>
    </td>
  );
  return (
    <section aria-labelledby="compare">
      <h2 id="compare" className="mb-4 text-3xl">Compare it</h2>
      <Field label="With another one" className="max-w-md">
        {(control) => (
          <select {...control} className="input" value={other} onChange={(event) => setOther(event.target.value)}>
            <option value="">Choose an item</option>
            {options.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        )}
      </Field>
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
      {other && loading && !data && <Skeleton className="mt-4 h-40" />}
      {other && data && (
        <div className={`block-card mt-4 overflow-x-auto ${loading ? 'opacity-50' : ''}`}>
          <table className="w-full min-w-[34rem] text-left">
            <thead><tr className="border-b-[1.5px]"><th className="px-4 py-3" scope="col"><span className="sr-only">Feature</span></th><th className="px-4 py-3" scope="col">{data.a.name}</th><th className="px-4 py-3" scope="col">{data.b.name}</th></tr></thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.feature} className="border-b-[1.5px] last:border-0">
                  <th scope="row" className="px-4 py-2.5 align-top font-normal text-soft">{row.feature}</th>
                  {Cell({ text: row.a, better: row.better === 'a' })}
                  {Cell({ text: row.b, better: row.better === 'b' })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
