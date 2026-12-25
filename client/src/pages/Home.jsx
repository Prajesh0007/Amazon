import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, House, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { Link } from '../components/Link';
import { useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import Scene from '../three/Scene';

/** The way into each shop when the browser cannot draw the city. */
const ShopDoors = () => (
  <ul className="wrap grid min-h-dvh grid-cols-2 content-center gap-3 py-20 sm:grid-cols-4">
    {SERVICES.map(({ id, name, path, icon: Icon }) => (
      <li key={id} data-hue={id}>
        <Link to={path} className="block-card block-lift grid justify-items-start gap-3 p-4 font-display text-xl"><Icon size={34} className="text-hue" aria-hidden="true" /> {name}</Link>
      </li>
    ))}
  </ul>
);

const tell = (move, on) => window.dispatchEvent(new CustomEvent('city-move', { detail: { move, on } }));

/** A key that moves the camera for as long as it is held. */
const Move = ({ move, label, icon: Icon, className = '' }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`icon-key grid size-11 touch-none select-none place-items-center ${className}`}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); tell(move, true); }}
    onPointerUp={() => tell(move, false)}
    onPointerCancel={() => tell(move, false)}
    onKeyDown={(event) => [' ', 'Enter'].includes(event.key) && tell(move, true)}
    onKeyUp={() => tell(move, false)}
    onBlur={() => tell(move, false)}
  >
    <Icon size={20} aria-hidden="true" />
  </button>
);

/** The city and nothing else. Each of the seven buildings is the way into its shop. */
export default function Home() {
  useTitle();
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const opened = () => setReady(true);
    window.addEventListener('city-ready', opened);
    return () => window.removeEventListener('city-ready', opened);
  }, []);
  return (
    <section className="relative h-dvh overflow-hidden bg-linear-to-b from-[#5d9bd0] to-[#dfeaf0] dark:from-[#050b18] dark:to-[#26314d]" onPointerDown={() => setMoved(true)}>
      <h1 className="sr-only">Seven shops in one city</h1>
      {/* The buildings cannot be reached with a keyboard or heard by a screen reader, so the same doors are here. */}
      <nav aria-label="Sites in this town" className="absolute inset-x-0 bottom-5 z-10 flex justify-center">
        <ul className="flex flex-wrap justify-center gap-2">
          {SERVICES.map(({ id, name, path }) => <li key={id} data-hue={id}><Link to={path} className="btn btn-primary sr-only focus:not-sr-only focus:!px-5 focus:!py-2">{name}</Link></li>)}
        </ul>
      </nav>
      <Scene scene="town" className={`absolute inset-0 transition-opacity duration-1000 ${ready ? '' : 'opacity-0'}`} fallback={<ShopDoors />} fallen={() => setReady(true)} />
      {!ready && <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center font-display text-3xl text-white">Opening the city</p>}
      {ready && (
        <>
          <p className={`pointer-events-none absolute bottom-5 left-3 right-[4.6rem] z-10 mx-auto w-fit max-w-md sm:inset-x-4 rounded-[14px] bg-paper/90 px-4 py-2 text-center transition-opacity duration-700 sm:bottom-6 ${moved ? 'opacity-0' : ''}`}>Drag to travel, pinch or scroll to go nearer. Press a building to go in.</p>
          <div role="group" aria-label="Move around the city" className="absolute bottom-5 right-3 z-20 flex items-end gap-2 sm:right-5">
            <div className="grid grid-cols-3 gap-1.5 max-sm:hidden">
              <Move move="left" label="Turn left" icon={RotateCcw} /><Move move="north" label="Forward" icon={ChevronUp} /><Move move="right" label="Turn right" icon={RotateCw} />
              <Move move="west" label="Left" icon={ChevronLeft} /><Move move="home" label="Back to the start" icon={House} /><Move move="east" label="Right" icon={ChevronRight} />
              <Move move="south" label="Back" icon={ChevronDown} className="col-start-2" />
            </div>
            <div className="grid gap-1.5"><Move move="home" label="Back to the start" icon={House} className="sm:!hidden" /><Move move="in" label="Nearer" icon={Plus} /><Move move="out" label="Further away" icon={Minus} /></div>
          </div>
        </>
      )}
    </section>
  );
}
