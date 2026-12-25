import { useEffect, useState } from 'react';
import api from '../api/apiClient';
import { Notice } from './ui';

/** Whoever is on the way shows where they are, every five seconds, until they stop or the job is over. */
export default function ShareWhere({ path, who, start = false }) {
  const [on, setOn] = useState(start);
  const [problem, setProblem] = useState(null);
  useEffect(() => {
    if (!on) return undefined;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(({ coords }) => {
      if (Date.now() - last < 5000) return;
      last = Date.now();
      api.put(path, { lat: coords.latitude, lng: coords.longitude }).then(() => setProblem(null)).catch(() => {});
    }, () => setProblem('Your phone did not share its location. Check its settings.'), { enableHighAccuracy: true, maximumAge: 5000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [path, on]);
  if (!navigator.geolocation) return null;
  return (
    <>
      <label className="mt-3 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={on} onChange={(event) => { setProblem(null); setOn(event.target.checked); }} /> Show {who} where I am</label>
      {on && !problem && <p className="mt-1 text-soft">Keep this page open while you drive.</p>}
      {problem && on && <Notice tone="error" className="mt-3">{problem}</Notice>}
    </>
  );
}
