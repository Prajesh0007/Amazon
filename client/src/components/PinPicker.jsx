import { lazy, Suspense, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from './ui';

const RideMap = lazy(() => import('./RideMap'));

/** Marks a door on the map. It can be left out, because an address in words is enough to be found. */
export default function PinPicker({ label = 'Mark your door on the map (optional)', note = 'Then you can watch your order come closer.', value, onChange, className = '' }) {
  const [open, setOpen] = useState(false);
  const locate = () => navigator.geolocation?.getCurrentPosition(
    ({ coords }) => onChange({ lat: Number(coords.latitude.toFixed(5)), lng: Number(coords.longitude.toFixed(5)) }),
    () => toast.error('Your location is not available. Press the map instead.'),
    { timeout: 8000 },
  );
  if (!open) return <div className={className}><Button small onClick={() => setOpen(true)}><MapPin size={17} aria-hidden="true" /> {value ? 'Your door is marked. Change it' : label}</Button></div>;
  return (
    <div className={className}>
      <p className="mb-1.5 font-semibold">{label}</p>
      <div className="block-card h-64 overflow-hidden"><Suspense fallback={null}><RideMap drop={value && { ...value, address: 'here' }} words={['', 'Marked']} onPick={onChange} /></Suspense></div>
      <p className="mt-1 text-soft">Press the map where it is. {note}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {navigator.geolocation && <Button small onClick={locate}><LocateFixed size={17} aria-hidden="true" /> Use my location</Button>}
        {value && <Button small onClick={() => onChange(undefined)}>Remove the mark</Button>}
        <Button small onClick={() => setOpen(false)}>Done</Button>
      </div>
    </div>
  );
}
