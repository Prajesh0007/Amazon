import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, Hand, House, Minus, Plus } from 'lucide-react';
import { Link } from '../components/Link';
import { useSky, useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import Scene from '../three/Scene';

/** The way into each shop while the city is on its way, and for browsers that cannot draw it. */
const ShopDoors = () => (
  <ul className="wrap grid min-h-dvh grid-cols-2 content-center gap-3 py-20 sm:grid-cols-4">
    {SERVICES.map(({ id, name, shop, path, icon: Icon }) => (
      <li key={id} data-hue={id}>
        <Link to={path} className="block-card block-lift grid justify-items-start gap-3 p-4 font-display text-xl"><Icon size={34} className="text-hue" aria-hidden="true" /> <span>{shop}<span className="block font-sans text-base text-soft">{name}</span></span></Link>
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
  const sky = useSky();
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false); // No 3D here, so there is nothing to fly through.
  const [moved, setMoved] = useState(false);
  const [mode, setMode] = useState('travel'); // What dragging does.
  useEffect(() => {
    const opened = () => setReady(true);
    const flown = () => setMoved(true);
    window.addEventListener('city-ready', opened);
    window.addEventListener('keydown', flown);
    return () => { window.removeEventListener('city-ready', opened); window.removeEventListener('keydown', flown); };
  }, []);
  return (
    <section className={`relative h-dvh overflow-hidden bg-linear-to-b ${{ day: 'from-[#5d9bd0] to-[#dfeaf0]', evening: 'from-[#0b2354] to-[#d9967a]', night: 'from-[#03060f] to-[#141b2e]' }[sky]}`} onPointerDown={() => setMoved(true)} onWheel={() => setMoved(true)}>
      <h1 className="sr-only">Seven shops in one city</h1>
      {/* The buildings cannot be reached with a keyboard or heard by a screen reader, so the same doors are here. */}
      {ready && !flat && <nav aria-label="Sites in this town" className="absolute inset-x-0 bottom-5 z-10 flex justify-center">
        <ul className="flex flex-wrap justify-center gap-2">
          {SERVICES.map(({ id, name, shop, path }) => <li key={id} data-hue={id}><Link to={path} className="btn btn-primary sr-only focus:not-sr-only focus:!px-5 focus:!py-2">{shop}, {name}</Link></li>)}
        </ul>
      </nav>}
      <Scene scene="town" sky={sky} className={`absolute inset-0 transition-opacity duration-1000 ${ready ? '' : 'opacity-0'}`} fallback={<ShopDoors />} fallen={() => { setReady(true); setFlat(true); }} />
      {!ready && <div className="absolute inset-0 overflow-y-auto"><ShopDoors /><p role="status" className="pointer-events-none fixed inset-x-0 bottom-6 text-center font-display text-xl text-white">Opening the city</p></div>}
      {ready && !flat && (
        <>
          <p className={`pointer-events-none absolute left-3 right-3 top-20 z-10 mx-auto w-fit max-w-lg rounded-[14px] bg-paper/90 px-4 py-2 text-center transition-opacity duration-700 sm:bottom-24 sm:top-auto sm:max-w-md ${moved ? 'opacity-0' : ''}`}>Drag or scroll to travel. Pinch or press + to fly closer. Choose “Look around” to look anywhere. Press a building to go in.</p>
          <div role="group" aria-label="What dragging does" className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            {[['travel', 'Travel', Hand], ['look', 'Look around', Eye]].map(([id, name, Icon]) => <button key={id} type="button" className="chip !min-h-12" aria-pressed={mode === id} onClick={() => { setMode(id); tell('mode', id); }}><Icon size={19} aria-hidden="true" />{name}</button>)}
          </div>
          <div role="group" aria-label="Travel" className="absolute bottom-5 left-5 z-20 grid grid-cols-3 gap-1.5 max-md:hidden">
            <Move move="lower" label="Lower" icon={ArrowDownToLine} /><Move move="north" label="Forward" icon={ChevronUp} /><Move move="higher" label="Higher" icon={ArrowUpToLine} />
            <Move move="west" label="Left" icon={ChevronLeft} /><Move move="south" label="Back" icon={ChevronDown} /><Move move="east" label="Right" icon={ChevronRight} />
          </div>
          <div role="group" aria-label="Move around the city" className="absolute bottom-20 right-3 z-20 flex items-end gap-2 md:bottom-5 md:right-5">
            <div className="grid grid-cols-3 gap-1.5 max-md:hidden">
              <Move move="tiltup" label="Look up" icon={ChevronUp} className="col-start-2 row-start-1" />
              <Move move="left" label="Look left" icon={ChevronLeft} className="col-start-1 row-start-2" /><Move move="home" label="Back to the start" icon={House} className="col-start-2 row-start-2" /><Move move="right" label="Look right" icon={ChevronRight} className="col-start-3 row-start-2" />
              <Move move="tiltdown" label="Look down" icon={ChevronDown} className="col-start-2 row-start-3" />
            </div>
            <div className="grid gap-1.5">
              <Move move="home" label="Back to the start" icon={House} className="md:!hidden" />
              <Move move="higher" label="Higher" icon={ArrowUpToLine} className="md:!hidden" /><Move move="lower" label="Lower" icon={ArrowDownToLine} className="md:!hidden" />
              <Move move="in" label="Nearer" icon={Plus} /><Move move="out" label="Further away" icon={Minus} />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
