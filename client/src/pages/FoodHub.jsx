import { useState } from 'react';
import { BookTable, MyTables } from '../components/Tables';
import { Button } from '../components/ui';
import useAuthStore from '../store/useAuthStore';
import { useSearchParams } from 'react-router-dom';
import BuyAgain from '../components/BuyAgain';
import CartBar from '../components/CartBar';
import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Offers from '../components/Offers';
import { clock, inr, isOpen } from '../lib/format';
import { useApi, useNow, useTitle } from '../lib/hooks';
import StartGroup from '../components/StartGroup';

/** The kitchens. Choosing one shows only its dishes. */
function Kitchens() {
  const { data } = useApi('/products/businesses', { businessType: 'Restaurant' });
  const [params, setParams] = useSearchParams();
  const now = useNow();
  const user = useAuthStore((state) => state.user);
  const tables = useApi(user ? '/tables/mine' : null);
  const [seating, setSeating] = useState(null);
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
    <>
    <section className="wrap mt-8" aria-label="Kitchens">
      <h2 className="mb-3 text-2xl">Who is cooking</h2>
      <div className="roll grid gap-4 sm:grid-cols-2">
        {data.map((kitchen) => (
          <div key={kitchen._id} className="grid gap-2">
          <button type="button" aria-pressed={chosen === kitchen.name} onClick={() => choose(kitchen.name)} className={`block-card block-lift px-5 py-4 text-left ${chosen === kitchen.name ? '!border-hue' : ''}`}>
            <span className="min-w-0">
              <span className="block font-display text-2xl leading-tight">{kitchen.name}</span>
              <span className="block text-soft">{kitchen.tags?.join(", ")}</span>
              <span className="block">About {kitchen.avgDeliveryTime}, {inr(kitchen.avgCostForTwo)} for two</span>
              {kitchen.hours && <span className="block font-semibold">{isOpen(kitchen, now) ? `Open until ${clock(kitchen.hours.closes)}` : `Closed now. Cooks from ${clock(kitchen.hours.opens)} to ${clock(kitchen.hours.closes)}`}</span>}
              <span className="block font-semibold text-hue">{chosen === kitchen.name ? 'Showing this menu' : 'Show this menu'}</span>
            </span>
          </button>
          {kitchen.seats > 0 && <Button className="justify-self-start" onClick={() => setSeating(kitchen)}>Eat there, book a table<span className="sr-only"> {kitchen.name}</span></Button>}
          </div>
        ))}
      </div>
      {seating && <BookTable kitchen={seating} onClose={() => setSeating(null)} onDone={tables.reload} />}
    </section>
    <MyTables list={tables} />
    </>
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
        <StartGroup />
        <Catalogue serviceType="Food" search="Search dishes" toggles={[['veg', 'Vegetarian only'], ['quick', 'Cooks in 15 minutes'], ['filling', 'High in protein'], ['light', 'Under 500 kcal']]} />
        <BuyAgain serviceType="Food" />
        <CartBar />
      </Sheet>
    </div>
  );
}
