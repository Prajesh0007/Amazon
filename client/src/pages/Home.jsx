import { Link } from '../components/Link';
import { useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import Scene from '../three/Scene';

/** The way into each shop when the browser cannot draw the town. */
const ShopDoors = () => (
  <ul className="wrap grid min-h-dvh grid-cols-2 content-center gap-3 py-20 sm:grid-cols-4">
    {SERVICES.map(({ id, name, path, icon: Icon }) => (
      <li key={id} data-hue={id}>
        <Link to={path} className="block-card block-lift grid justify-items-start gap-3 p-4 font-display text-xl"><Icon size={34} className="text-hue" aria-hidden="true" /> {name}</Link>
      </li>
    ))}
  </ul>
);

/** The street and nothing else. Each building is the way into its shop. */
export default function Home() {
  useTitle();
  return (
    <section className="relative h-dvh overflow-hidden bg-[#cfe0ea] dark:bg-[#0d1826]">
      <h1 className="sr-only">Seven shops on one street</h1>
      {/* The buildings cannot be reached with a keyboard or heard by a screen reader, so the same doors are here. */}
      <nav aria-label="Sites in this town" className="absolute inset-x-0 bottom-5 z-10 flex justify-center">
        <ul className="flex flex-wrap justify-center gap-2">
          {SERVICES.map(({ id, name, path }) => <li key={id} data-hue={id}><Link to={path} className="btn btn-primary sr-only focus:not-sr-only focus:!px-5 focus:!py-2">{name}</Link></li>)}
        </ul>
      </nav>
      <Scene scene="town" className="absolute inset-0" fallback={<ShopDoors />} />
    </section>
  );
}
