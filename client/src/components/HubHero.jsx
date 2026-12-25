import { serviceById } from '../lib/services';
import Scene from '../three/Scene';

/**
 * The top of each site: what it is for, and its building from the town, close up. It stays in
 * place while the shop, a <Sheet>, slides over it, and the camera walks round the building.
 */
export default function HubHero({ id, title, text, children, desk = false }) {
  const { shop } = serviceById(id) || serviceById('Stay'); // A villa or a cabin still belongs to the stays.
  return (
    <section className="hero-pin stage overflow-hidden">
      <div className="hero-body wrap grid items-center gap-x-8 md:grid-cols-[1.1fr_1fr]">
        <div className="hero-words relative z-10 pt-10 md:py-16">
          <h1 className="max-w-[13ch] text-[2.9rem] leading-[1.02] sm:text-7xl">{desk ? title : shop}</h1>
          {!desk && <p className="mt-3 font-display text-2xl leading-tight sm:text-3xl">{title}</p>}
          <p className="mt-4 max-w-[44ch] text-lg">{text}</p>
          {children && <div className="mt-6">{children}</div>}
        </div>
        <Scene id={id} className="h-64 sm:h-80 md:h-[29rem]" />
      </div>
    </section>
  );
}

export const Sheet = ({ children }) => <div className="sheet-of-page tinted -mt-6">{children}</div>;
