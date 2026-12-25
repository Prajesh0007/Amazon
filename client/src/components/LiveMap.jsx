import { lazy, Suspense } from 'react';
import { awayText } from '../lib/distance';
import { useNow } from '../lib/hooks';

const RideMap = lazy(() => import('./RideMap'));
const FRESH = 90_000;

/** Someone on their way to you, on a map that moves with them. `car` is where they are, sent by their phone. */
export default function LiveMap({ from, to, car, who, waiting, goal = to, coming }) {
  const now = useNow(10_000);
  const live = car && now - Date.parse(car.at) < FRESH;
  const ago = car && Math.max(1, Math.round((now - Date.parse(car.at)) / 60_000));
  return (
    <section className="block-card overflow-hidden" aria-label="Live map">
      <div className="h-72 sm:h-80"><Suspense fallback={<div className="h-full bg-line/60" />}><RideMap pickup={from} drop={to} car={car} words={['From', 'Your door']} carName={who} /></Suspense></div>
      <div className="px-5 py-3.5" aria-live="polite">
        {car ? (
          <>
            <p className="flex items-center gap-2 font-semibold">{live && <span className="live-dot" aria-hidden="true" />}{live ? coming || `${who} is on the way` : `${who} was seen here ${ago} min ago`}</p>
            {live && goal?.lat && <p>{awayText(car, goal)}</p>}
            {!to && <p className="text-soft">Mark your door on the map next time to see how far away they are.</p>}
          </>
        ) : <p className="text-soft">{waiting}</p>}
      </div>
    </section>
  );
}
