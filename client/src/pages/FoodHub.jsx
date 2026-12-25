import { Link } from '../components/Link';
import { MyTables } from '../components/Tables';
import { Photo, Stars } from '../components/ui';
import useAuthStore from '../store/useAuthStore';
import BuyAgain from '../components/BuyAgain';
import CartBar from '../components/CartBar';
import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Offers from '../components/Offers';
import { clock, inr, isOpen, photoAt } from '../lib/format';
import { useApi, useNow, useTitle } from '../lib/hooks';
import StartGroup from '../components/StartGroup';

/** Every restaurant, each with its own menu a press away. */
function Restaurants() {
  const { data } = useApi('/products/businesses', { businessType: 'Restaurant' });
  const now = useNow();
  const user = useAuthStore((state) => state.user);
  const tables = useApi(user ? '/tables/mine' : null);
  if (!data?.length) return null;
  return (
    <>
      <section className="wrap mt-8" aria-labelledby="restaurants">
        <h2 id="restaurants" className="mb-3 text-3xl">Restaurants</h2>
        <ul className="roll grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((place) => (
            <li key={place._id} className="block-card block-lift relative overflow-hidden">
              {place.photo && <Photo src={photoAt(place.photo, 620)} className="aspect-[5/2] w-full" />}
              <div className="grid gap-0.5 px-5 py-4">
                <h3 className="font-display text-2xl leading-tight wrap-anywhere"><Link to={`/restaurant/${place._id}`} className="after:absolute after:inset-0">{place.name}</Link></h3>
                <p className="text-soft">{place.tags?.join(', ')}</p>
                {place.numReviews > 0 && <Stars rating={place.rating} count={place.numReviews} />}
                <p>About {place.avgDeliveryTime}, {inr(place.avgCostForTwo)} for two</p>
                {(place.closed || place.hours) && <p className="font-semibold">{place.closed ? 'Not taking orders right now' : isOpen(place, now) ? `Open until ${clock(place.hours.closes)}` : `Closed now. Cooks from ${clock(place.hours.opens)} to ${clock(place.hours.closes)}`}</p>}
                <p className="font-semibold text-hue" aria-hidden="true">See the menu</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4">Do you cook? <Link to={user?.role === 'seller' ? '/seller' : '/partner'} className="link">Open your own restaurant here</Link></p>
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
        <Restaurants />
        <StartGroup />
        <Catalogue serviceType="Food" search="Search dishes" toggles={[['veg', 'Vegetarian only'], ['quick', 'Cooks in 15 minutes'], ['filling', 'High in protein'], ['light', 'Under 500 kcal']]} />
        <BuyAgain serviceType="Food" />
        <CartBar />
      </Sheet>
    </div>
  );
}
