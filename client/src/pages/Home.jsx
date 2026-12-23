import { Link, useGo } from '../components/Link';
import BuyAgain from '../components/BuyAgain';
import Deals from '../components/Deals';
import Offers from '../components/Offers';
import ProductRow from '../components/ProductRow';
import RecentlyViewed from '../components/RecentlyViewed';
import SpotlightCard from '../components/reactbits/SpotlightCard';
import TiltedCard from '../components/reactbits/TiltedCard';
import { Button } from '../components/ui';
import { inr, photoAt } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import useAppStore from '../store/useAppStore';
import Scene from '../three/Scene';

function Getaways() {
  const { data } = useApi('/products', { serviceType: 'Stay', bestSeller: 1, limit: 3 });
  const navigate = useGo();
  if (!data?.products.length) return null;
  return (
    <section className="wrap mt-20">
      <h2 className="text-4xl">A weekend out of the city</h2>
      <p className="mb-5 mt-1 text-soft">Rooms are held the moment you book.</p>
      <div className="roll grid gap-5 md:grid-cols-3">
        {data.products.map((stay) => (
          <TiltedCard
            key={stay._id}
            imageSrc={photoAt(stay.images[0], 700)}
            altText={stay.name}
            captionText={stay.name}
            showTooltip={false}
            containerHeight="20rem"
            imageHeight="20rem"
            imageWidth="100%"
            rotateAmplitude={8}
            scaleOnHover={1.02}
            shadow={0}
            glare={0.25}
            radius={14}
            intro={false}
            gyroscope={false}
            onClick={() => navigate(`/product/${stay._id}`, { state: { product: stay, photo: photoAt(stay.images[0], 700) } })}
          >
            <div className="absolute inset-x-0 bottom-0 z-[3] m-3 flex items-end justify-between gap-3 rounded-[10px] bg-paper px-4 py-3">
              <span>
                <span className="block font-display text-lg leading-tight">{stay.name}</span>
                <span className="text-soft">{stay.place}</span>
              </span>
              <span className="whitespace-nowrap font-semibold text-lg tabular-nums">{inr(stay.price)}</span>
            </div>
          </TiltedCard>
        ))}
      </div>
    </section>
  );
}

const Invite = ({ title, children, action, color }) => {
  const dark = useAppStore((state) => state.theme === 'dark');
  return (
    <SpotlightCard theme={dark ? 'dark' : 'light'} spotlightColor={color} intensity={dark ? 0.35 : 0.9} className="!rounded-[14px]" style={{ '--spotlight-card-surface': 'var(--paper)', '--spotlight-card-border': 'var(--line)', '--spotlight-card-shadow': 'none' }}>
      <h2 className="text-2xl">{title}</h2>
      <p className="mb-4 mt-1.5 max-w-md text-soft">{children}</p>
      <Button to="/partner">{action}</Button>
    </SpotlightCard>
  );
};

/** The way into each shop when the browser cannot draw the town. */
const ShopDoors = () => (
  <ul className="wrap grid grid-cols-2 gap-3 py-8 sm:grid-cols-4">
    {SERVICES.map(({ id, name, path, icon: Icon }) => (
      <li key={id} data-hue={id}>
        <Link to={path} className="block-card block-lift grid justify-items-start gap-3 p-4 font-display text-xl"><Icon size={34} className="text-hue" aria-hidden="true" /> {name}</Link>
      </li>
    ))}
  </ul>
);

export default function Home() {
  useTitle();
  return (
    <>
      <section className="relative overflow-hidden bg-[#cfe0ea] dark:bg-[#0d1826]">
        <div className="wrap flex flex-col justify-between gap-x-10 gap-y-3 pt-7 sm:pt-9 lg:flex-row lg:items-end">
          <h1 className="text-[2.7rem] leading-[0.98] sm:text-6xl lg:text-[4.1rem]">Seven shops in one small town</h1>
          <p className="max-w-[36ch] text-lg lg:pb-1.5">Order dinner, fill the fridge, book a room or call a cab. Pick a building to go in.</p>
        </div>
        <Scene scene="town" className="h-[19rem] sm:h-[30rem] lg:h-[min(44rem,70vh)]" fallback={<ShopDoors />} />
      </section>

      <Offers />
      <Deals />
      <ProductRow title="Popular in the shopping centre" params={{ serviceType: 'Shopping', bestSeller: 1, limit: 8 }} more={['See all shopping', '/shopping-hub']} />
      <BuyAgain />
      <ProductRow title="Hot from the kitchen" text="Two kitchens, cooked when you order." params={{ serviceType: 'Food', bestSeller: 1, limit: 8 }} more={['See the menu', '/food-hub']} />
      <Getaways />
      <ProductRow compact title="For the fridge" text="Everyday things, lowest price first." params={{ serviceType: 'Grocery', sort: 'price-low', limit: 10 }} more={['Go to the market', '/grocery-hub']} />
      <RecentlyViewed />

      <section className="arrives wrap mt-20 grid gap-5 md:grid-cols-2">
        <Invite title="Open a shop here" action="Apply to sell" color="#d6b565">List what you make, see orders as they arrive and pack them from one desk. An admin checks each new seller.</Invite>
        <Invite title="Take rides and repair jobs" action="Apply as a captain" color="#8cc4c2">Go on duty when you like, pick the jobs that suit you and keep 80% of every fare.</Invite>
      </section>
    </>
  );
}
