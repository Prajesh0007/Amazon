import { useSearchParams } from 'react-router-dom';
import BuyAgain from '../components/BuyAgain';
import CartBar from '../components/CartBar';
import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Offers from '../components/Offers';
import { inr } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';

/** The kitchens. Choosing one shows only its dishes. */
function Kitchens() {
  const { data } = useApi('/products/businesses', { businessType: 'Restaurant' });
  const [params, setParams] = useSearchParams();
  if (!data?.length) return null;
  const chosen = params.get('brand');
  const choose = (name) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (chosen === name) next.delete('brand');
    else next.set('brand', name);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return (
    <section className="wrap mt-8" aria-label="Kitchens">
      <h2 className="mb-3 text-2xl">Who is cooking</h2>
      <div className="roll grid gap-4 sm:grid-cols-2">
        {data.map((kitchen) => (
          <button key={kitchen._id} type="button" aria-pressed={chosen === kitchen.name} onClick={() => choose(kitchen.name)} className={`block-card block-lift px-5 py-4 text-left ${chosen === kitchen.name ? '!border-hue' : ''}`}>
            <span className="min-w-0">
              <span className="block font-display text-2xl leading-tight">{kitchen.name}</span>
              <span className="block text-soft">{kitchen.tags?.join(", ")}</span>
              <span className="block">About {kitchen.avgDeliveryTime}, {inr(kitchen.avgCostForTwo)} for two</span>
              <span className="block font-semibold text-hue">{chosen === kitchen.name ? 'Showing this menu' : 'Show this menu'}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function FoodHub() {
  useTitle('Food');
  return (
    <div data-hue="Food">
      <HubHero id="Food" title="Dinner is on its way" text="Burgers, biryani, dosa and more. The square on each dish shows whether it is vegetarian." />
      <Sheet>
        <Offers serviceType="Food" />
        <Kitchens />
        <Catalogue serviceType="Food" search="Search dishes" toggles={[['veg', 'Vegetarian only'], ['quick', 'Cooks in 15 minutes']]} />
        <BuyAgain serviceType="Food" />
        <CartBar />
      </Sheet>
    </div>
  );
}
