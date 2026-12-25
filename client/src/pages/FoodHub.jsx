import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import CartBar from '../components/CartBar';
import HubHero, { Sheet } from '../components/HubHero';
import { Link } from '../components/Link';
import Offers from '../components/Offers';
import RestaurantCard from '../components/RestaurantCard';
import StartGroup from '../components/StartGroup';
import { MyTables } from '../components/Tables';
import { Button, Empty, Loading, Notice } from '../components/ui';
import { inr, plural } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';

const FILTERS = [['veg', 'Vegetarian'], ['quick', 'Cooks in 15 minutes'], ['filling', 'High in protein'], ['light', 'Under 500 kcal']];
const SORTS = [['', 'Suggested'], ['rating', 'Best rated'], ['fast', 'Fastest delivery'], ['cheap', 'Lowest cost']];

/** Restaurants only. Dishes live inside them, and searching for one brings up everyone who cooks it. */
export default function FoodHub() {
  useTitle('Food');
  const user = useAuthStore((state) => state.user);
  const [params, setParams] = useSearchParams();
  const get = (name) => params.get(name) || '';
  const [text, setText] = useState(get('find'));
  const tables = useApi(user ? '/tables/mine' : null);
  const kinds = useApi('/products/facets', { serviceType: 'Food' }).data?.categories || [];
  const query = { keyword: get('find'), category: get('category'), maxPrice: get('max'), sort: get('sort') };
  FILTERS.forEach(([name]) => { if (get(name)) query[name] = 1; });
  const { data, error, reload } = useApi('/products/restaurants', Object.fromEntries(Object.entries(query).filter(([, value]) => value)));
  const change = (next) => {
    const updated = new URLSearchParams(params);
    Object.entries(next).forEach(([name, value]) => (value ? updated.set(name, value) : updated.delete(name)));
    setParams(updated, { replace: true, preventScrollReset: true });
  };
  const clear = () => { setText(''); setParams({}, { replace: true, preventScrollReset: true }); };
  const picky = ['find', 'category', 'max', ...FILTERS.map(([name]) => name)].some(get);
  const searched = get('find') || get('category');
  return (
    <div data-hue="Food">
      <HubHero id="Food" title="Dinner is on its way" text="Pick a restaurant, or search for a dish to see who cooks it.">
        <form role="search" className="relative max-w-xl" onSubmit={(event) => { event.preventDefault(); change({ find: text.trim() }); document.getElementById('restaurants').scrollIntoView({ behavior: 'smooth' }); }}>
          <input className="input !min-h-14 !pr-16 text-lg" type="search" aria-label="Search for a restaurant or a dish" placeholder="Search for a restaurant or a dish" maxLength={80} value={text} onChange={(event) => { setText(event.target.value); if (!event.target.value) change({ find: '' }); }} />
          <button type="submit" aria-label="Search" className="btn btn-primary btn-small absolute right-2 top-1/2 !min-h-10 -translate-y-1/2"><Search size={20} strokeWidth={2.5} aria-hidden="true" /></button>
        </form>
      </HubHero>
      <Sheet>
        <Offers serviceType="Food" />
        {kinds.length > 1 && (
          <section className="wrap mt-9" aria-labelledby="craving">
            <h2 id="craving" className="mb-3 text-3xl">What do you feel like?</h2>
            <div className="scroll-row">{kinds.map(({ name }) => <button key={name} type="button" className="chip !min-h-12 !px-5 text-lg" aria-pressed={get('category') === name} onClick={() => change({ category: get('category') === name ? '' : name })}>{name}</button>)}</div>
          </section>
        )}
        <section className="wrap mt-9 scroll-mt-36" id="restaurants" aria-labelledby="places">
          <h2 id="places" className="text-3xl">{get('find') ? `Restaurants for “${get('find')}”` : get('category') ? `Restaurants that cook ${get('category').toLowerCase()}` : 'Restaurants that deliver to you'}</h2>
          <div className="scroll-row mt-3" role="group" aria-label="Filters">
            <select className="chip" aria-label="Sort by" value={get('sort')} onChange={(event) => change({ sort: event.target.value })}>{SORTS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
            {FILTERS.map(([name, label]) => <button key={name} type="button" className="chip" aria-pressed={Boolean(get(name))} onClick={() => change({ [name]: get(name) ? '' : '1' })}>{label}</button>)}
            {get('max') && <button type="button" className="chip" aria-pressed="true" onClick={() => change({ max: '' })}>Up to {inr(Number(get('max')))}</button>}
          </div>
          <p className="my-3 flex min-h-7 gap-4 text-soft"><span role="status">{data && !error ? plural(data.length, 'restaurant') : ''}</span>{picky && <button type="button" className="link" onClick={clear}>Clear all</button>}</p>
          {error && <Notice tone="error">{error} <button type="button" className="link" onClick={reload}>Try again</button></Notice>}
          {!data && !error && <Loading />}
          {data?.length === 0 && <Empty title="No restaurant cooks that yet" action={<Button variant="primary" onClick={clear}>See every restaurant</Button>}>Try another word, like dosa or pizza.</Empty>}
          {data?.length > 0 && <ul className="roll grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.map((place) => <RestaurantCard key={place._id} place={place} searched={searched} />)}</ul>}
          <p className="mt-5">Do you cook? <Link to={user?.role === 'seller' ? '/seller' : '/partner'} className="link">Open your own restaurant here</Link></p>
        </section>
        <MyTables list={tables} />
        <StartGroup />
        <CartBar />
      </Sheet>
    </div>
  );
}
