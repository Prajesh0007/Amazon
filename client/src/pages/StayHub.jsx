import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from '../components/Link';
import { Snowflake, Users } from 'lucide-react';
import StayMap from '../components/StayMap';
import Offers from '../components/Offers';
import HubHero, { Sheet } from '../components/HubHero';
import { SaveButton } from '../components/ProductCard';
import { Button, Empty, Field, Notice, Photo, Skeleton, Stars } from '../components/ui';
import { inr, isoDay, nightsBetween, photoAt, plural } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';
import { carryPhoto } from '../lib/photo';

/** The building at the top follows the kind of stay. */
const BUILDING = { Cabins: 'Cabin', Villas: 'Villa', Resorts: 'Villa', Houseboats: 'Houseboat' };

function StayCard({ stay, nights, query }) {
  return (
    <article className="block-card block-lift tilt relative grid h-full overflow-hidden sm:grid-cols-[15rem_1fr]">
      <Photo src={photoAt(stay.images?.[0], 620)} className="aspect-[5/3] h-full w-full sm:aspect-auto" />
      <SaveButton product={stay} className="absolute left-3 top-3" />
      <div className="flex flex-col p-4 sm:p-5">
        <h2 className="text-2xl"><Link to={`/product/${stay._id}?${query}`} state={{ product: stay, photo: photoAt(stay.images?.[0], 620) }} onClick={(event) => carryPhoto(event, stay._id)} className="after:absolute after:inset-0 after:content-['']">{stay.name}</Link></h2>
        <p className="text-soft">{stay.place}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5"><Users size={18} className="text-hue" aria-hidden="true" /> Sleeps {stay.maxGuests}</span>
          {stay.hasAC && <span className="inline-flex items-center gap-1.5"><Snowflake size={18} className="text-hue" aria-hidden="true" /> Air conditioned</span>}
          {stay.numReviews > 0 && <Stars rating={stay.rating} count={stay.numReviews} />}
        </p>
        <p className="mt-2 text-soft">{stay.amenities?.join(', ')}</p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
          <p>
            <span className="font-semibold text-2xl tabular-nums">{inr(stay.price)}</span> <span className="text-soft">a night</span>
            <span className="block text-soft">{inr(stay.price * nights * (1 + stay.taxRate))} for {plural(nights, 'night')} with tax</span>
          </p>
          <span className="btn btn-primary btn-small" aria-hidden="true">Choose this stay</span>
        </div>
      </div>
    </article>
  );
}

export default function StayHub() {
  useTitle('Stays');
  const [params, setParams] = useSearchParams();
  const from = params.get('from') || isoDay(7);
  const to = params.get('to') || isoDay(9);
  const guests = params.get('guests') || '2';
  const category = params.get('category') || '';
  const [draft, setDraft] = useState({ from, to, guests, find: params.get('find') || '' });
  const nights = Math.max(1, nightsBetween(from, to));
  const [map, setMap] = useState(false);

  const change = (next) => {
    const updated = new URLSearchParams(params);
    Object.entries(next).forEach(([name, value]) => (value ? updated.set(name, value) : updated.delete(name)));
    setParams(updated, { replace: true, preventScrollReset: true });
  };

  const filters = { serviceType: 'Stay', guests, from, to, limit: 48, category, keyword: params.get('find'), ac: params.get('ac') ? 1 : '', sort: params.get('sort') };
  const { data, loading, error, reload } = useApi('/products', Object.fromEntries(Object.entries(filters).filter(([, value]) => value)));
  const facets = useApi('/products/facets', { serviceType: 'Stay' });
  const query = new URLSearchParams({ from, to, guests }).toString();
  const badDates = nightsBetween(draft.from, draft.to) < 1;

  return (
    <div data-hue="Stay">
      <HubHero id={BUILDING[category] || 'Stay'} title="Somewhere to sleep" text="Villas, cabins, houseboats and city rooms. Set your dates once and every price shows the full cost of your trip.">
        <form
          className="block-card grid gap-3 p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!badDates) change(draft);
          }}
        >
          <Field className="sm:col-span-2" label="Where" placeholder="Goa, Lonavala, Coorg" value={draft.find} maxLength={60} onChange={(e) => setDraft({ ...draft, find: e.target.value })} />
          <Field label="Check in" type="date" required min={isoDay()} max={isoDay(364)} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value, to: nightsBetween(e.target.value, draft.to) < 1 ? isoDay(nightsBetween(isoDay(), e.target.value) + 1) : draft.to })} />
          <Field label="Check out" type="date" required min={draft.from} value={draft.to} error={badDates ? 'Choose a day after check in.' : undefined} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
          <Field label="Guests">
            {(control) => <select {...control} className="input" value={draft.guests} onChange={(e) => setDraft({ ...draft, guests: e.target.value })}>{[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{plural(n, 'guest')}</option>)}</select>}
          </Field>
          <Button type="submit" variant="primary" className="self-end" disabled={badDates}>Find stays</Button>
        </form>
      </HubHero>

      <Sheet>
        <Offers serviceType="Stay" />
        <section className="wrap mt-8" aria-label="Stays">
          <div className="scroll-row mb-5" role="group" aria-label="Kind of stay">
            <button type="button" className="chip" aria-pressed={!category} onClick={() => change({ category: '' })}>Everything</button>
            {facets.data?.categories.map(({ name }) => <button key={name} type="button" className="chip" aria-pressed={category === name} onClick={() => change({ category: category === name ? '' : name })}>{name}</button>)}
            <button type="button" className="chip" aria-pressed={Boolean(params.get('ac'))} onClick={() => change({ ac: params.get('ac') ? '' : '1' })}>Air conditioned</button>
            <button type="button" className="chip" aria-pressed={params.get('sort') === 'price-low'} onClick={() => change({ sort: params.get('sort') === 'price-low' ? '' : 'price-low' })}>Lowest price first</button>
          </div>
          {data?.products.some((stay) => stay.at) && <Button className="mb-5" onClick={() => setMap(!map)}>{map ? 'Show the list' : 'Show on a map'}</Button>}
          {map && data && <><div className="block-card mb-3 h-[28rem] overflow-hidden"><StayMap stays={data.products} query={query} /></div><p className="mb-5 text-soft">Places are shown roughly. The host tells you the way once you have booked.</p></>}
          {error && <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>}
          {!data && !error && <div className="grid gap-5 lg:grid-cols-2">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-64" />)}</div>}
          {data?.products.length === 0 && <Empty title="No stay fits that search" action={<Button variant="primary" onClick={() => { setDraft({ ...draft, find: '', guests: '2' }); setParams({}, { replace: true, preventScrollReset: true }); }}>Show every stay</Button>}>Everything there may be full on those nights. Try other dates, fewer guests or a different place.</Empty>}
          {data && !map && <div className={`roll grid gap-5 lg:grid-cols-2 ${loading ? 'opacity-50' : ''}`}>{data.products.map((stay) => <div key={stay._id}><StayCard stay={stay} nights={nights} query={query} /></div>)}</div>}
        </section>
      </Sheet>
    </div>
  );
}
