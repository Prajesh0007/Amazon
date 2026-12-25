import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from '../components/Link';
import api, { messageFrom } from '../api/apiClient';
import Catalogue from '../components/Catalogue';
import ProductGrid from '../components/ProductGrid';
import RestaurantCard from '../components/RestaurantCard';
import { PageHead } from '../components/ui';
import { inr, plural } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { serviceById } from '../lib/services';

const SORT_WORDS = { 'price-low': 'lowest price first', 'price-high': 'highest price first', rating: 'best rated first' };

/** Says how the sentence was understood, so a surprising result can be explained. */
const describe = (filters) =>
  [
    filters.veg && 'vegetarian',
    filters.keyword && `“${filters.keyword}”`,
    filters.serviceType && `in ${serviceById(filters.serviceType)?.name.toLowerCase()}`,
    filters.minPrice && `over ${inr(filters.minPrice)}`,
    filters.maxPrice && `up to ${inr(filters.maxPrice)}`,
    SORT_WORDS[filters.sort],
  ].filter(Boolean).join(', ');

function Results({ query }) {
  const [state, setState] = useState({ query: null, data: null, error: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api
      .post('/ai/search', { query }, { signal: controller.signal })
      .then(({ data }) => setState({ query, data, error: null }))
      .catch((error) => !controller.signal.aborted && setState({ query, data: null, error: messageFrom(error) }));
    return () => controller.abort();
  }, [query, round]);
  const { data, error } = state;
  const service = serviceById(data?.params.serviceType);
  const understood = data && describe(data.params);
  return (
    <div data-hue={data?.params.serviceType} className="wrap py-8">
      <PageHead title={`Results for “${query}”`} scene={{ scene: 'hub', id: data?.params.serviceType || 'Shopping' }}>
        {data && <span role="status">{data.restaurants.length > 0 ? plural(data.restaurants.length, 'restaurant') : plural(data.total, 'item')}{understood && `: ${understood}`}. {service && <Link className="link" to={service.path}>Open {service.name.toLowerCase()}</Link>}</span>}
      </PageHead>
      {state.query === query && data?.restaurants.length > 0 && (
        <section className="mb-10" aria-labelledby="eat">
          <h2 id="eat" className="mb-3 text-3xl">Restaurants</h2>
          <ul className="roll grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.restaurants.map((place) => <RestaurantCard key={place._id} place={place} searched={data.params.keyword} />)}</ul>
        </section>
      )}
      {(!data?.restaurants.length || data.total > 0 || state.query !== query) && <ProductGrid data={data} loading={state.query !== query} error={error} onRetry={() => setRound(round + 1)} />}
    </div>
  );
}

export default function Search() {
  const [params] = useSearchParams();
  const query = params.get('q')?.trim();
  useTitle(query ? `Search: ${query}` : 'Search');
  if (query) return <Results query={query} />;
  return (
    <div className="py-8">
      <div className="wrap"><PageHead title="Everything in town" scene={{ scene: 'hub', id: 'Shopping' }}>Look through every shop at once. For food, open a restaurant.</PageHead></div>
      <Catalogue brands />
    </div>
  );
}
