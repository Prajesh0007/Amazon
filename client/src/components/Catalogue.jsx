import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { inr, plural } from '../lib/format';
import { useApi } from '../lib/hooks';
import ProductGrid from './ProductGrid';
import { Field, Pager } from './ui';

const SORTS = [['', 'Newest'], ['price-low', 'Lowest price'], ['price-high', 'Highest price'], ['rating', 'Best rated']];

/** Four round price limits, based on what this shop really charges. */
const priceSteps = (top) => {
  const nice = (value) => {
    const unit = 10 ** Math.max(1, Math.floor(Math.log10(value)));
    return Math.max(unit / 2, Math.round(value / (unit / 2)) * (unit / 2));
  };
  return [...new Set([0.08, 0.2, 0.45, 0.75].map((part) => nice(top * part)))].filter((step) => step < top);
};

/**
 * Filters and results for one shop. Filters live in the address, so a filtered page can be
 * shared, bookmarked, and survives the back button.
 */
export default function Catalogue({ serviceType, search = 'Search this shop', toggles = [], extra = {}, compact, brands = false }) {
  const [params, setParams] = useSearchParams();
  const get = (name) => params.get(name) || '';
  const [text, setText] = useState(get('find'));
  const facets = useApi('/products/facets', serviceType ? { serviceType } : {});

  const change = (next) => {
    const updated = new URLSearchParams(params);
    updated.delete('page');
    Object.entries(next).forEach(([name, value]) => (value ? updated.set(name, value) : updated.delete(name)));
    setParams(updated, { replace: true, preventScrollReset: true });
  };
  const clear = () => {
    setText('');
    const kept = new URLSearchParams();
    if (get('q')) kept.set('q', get('q'));
    setParams(kept, { replace: true });
  };

  const query = { serviceType, keyword: get('find'), category: get('category'), brand: get('brand'), maxPrice: get('max'), sort: get('sort'), page: get('page') || 1, limit: 24, ...extra };
  toggles.forEach(([name]) => {
    if (get(name)) query[name] = 1;
  });
  const { data, loading, error, reload } = useApi('/products', Object.fromEntries(Object.entries(query).filter(([, value]) => value)));
  const filtered = ['find', 'category', 'brand', 'max', ...toggles.map(([name]) => name)].some(get);

  return (
    <section className="wrap mt-8" aria-label="Items">
      <div className="scroll-row mb-3" role="group" aria-label="Categories">
        <button type="button" className="chip" aria-pressed={!get('category')} onClick={() => change({ category: '' })}>Everything</button>
        {facets.data?.categories.map(({ name, count }) => (
          <button key={name} type="button" className="chip" aria-pressed={get('category') === name} onClick={() => change({ category: get('category') === name ? '' : name })}>
            {name} <span className="tabular-nums opacity-75">{count}</span>
          </button>
        ))}
      </div>

      <div className="mb-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.6fr)_repeat(3,minmax(9rem,1fr))]">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            change({ find: text.trim() });
          }}
        >
          <Field label={search}>
            {(control) => (
              <div className="relative">
                <input {...control} className="input !pr-12" type="search" value={text} maxLength={80} onChange={(event) => { setText(event.target.value); if (!event.target.value) change({ find: '' }); }} />
                <button type="submit" aria-label="Search" className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[8px] text-hue"><Search size={20} strokeWidth={2.5} aria-hidden="true" /></button>
              </div>
            )}
          </Field>
        </form>
        <Field label="Price">
          {(control) => (
            <select {...control} className="input" value={get('max')} onChange={(event) => change({ max: event.target.value })}>
              <option value="">Any price</option>
              {[...new Set([...priceSteps(facets.data?.maxPrice || 0), ...(get('max') ? [Number(get('max'))] : [])])].sort((a, b) => a - b).map((step) => <option key={step} value={step}>Up to {inr(step)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Sort by">
          {(control) => (
            <select {...control} className="input" value={get('sort')} onChange={(event) => change({ sort: event.target.value })}>
              {SORTS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          )}
        </Field>
        {brands ? (
          <Field label="Brand">
            {(control) => (
              <select {...control} className="input" value={get('brand')} onChange={(event) => change({ brand: event.target.value })}>
                <option value="">Any brand</option>
                {facets.data?.brands.map(({ name }) => <option key={name}>{name}</option>)}
              </select>
            )}
          </Field>
        ) : (
          toggles.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-0.5">
              {toggles.map(([name, label]) => <button key={name} type="button" className="chip" aria-pressed={Boolean(get(name))} onClick={() => change({ [name]: get(name) ? '' : '1' })}>{label}</button>)}
            </div>
          )
        )}
      </div>

      <div className="mb-4 flex min-h-7 items-center gap-4 text-soft">
        <p role="status">{data && !error ? plural(data.total, 'item') : ''}</p>
        {filtered && <button type="button" className="link" onClick={clear}>Clear filters</button>}
      </div>

      <ProductGrid data={data} loading={loading} error={error} onRetry={reload} onClear={filtered ? clear : undefined} compact={compact} />
      {data && (
        <Pager
          page={data.page}
          pages={data.pages}
          onPage={(page) => {
            const updated = new URLSearchParams(params);
            updated.set('page', page);
            setParams(updated);
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </section>
  );
}
