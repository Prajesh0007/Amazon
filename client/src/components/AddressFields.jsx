import { LocateFixed } from 'lucide-react';
import api from '../api/apiClient';
import { useAction } from '../lib/hooks';
import PinPicker from './PinPicker';
import { Button, Field, Notice } from './ui';

const said = (message) => Object.assign(new Error(), { response: { data: { message } } });
const whereAmI = () => new Promise((ok, fail) => navigator.geolocation.getCurrentPosition(({ coords }) => ok({ lat: Number(coords.latitude.toFixed(5)), lng: Number(coords.longitude.toFixed(5)) }), () => fail(said('Your location is not available. Allow it in your browser, or type the address.')), { enableHighAccuracy: true, timeout: 10_000 }));

/** The same address form at checkout and in the profile, matching what the server accepts. */
export default function AddressFields({ value, onChange, errors = {}, prefix = '' }) {
  const bind = (name) => ({ value: value[name] || '', onChange: (event) => onChange({ ...value, [name]: event.target.value, at: undefined }), error: errors[prefix + name], required: true });
  const locate = useAction(async () => {
    const at = await whereAmI();
    const { data } = await api.get('/bookings/place-name', { params: at }).catch(() => ({ data: {} }));
    onChange({ ...value, at, ...(data.address && { address: data.address, city: data.city || value.city, postalCode: data.postalCode || '' }) });
    if (!data.address) throw said('Your door is marked on the map, but its address was not found. Type it below.');
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {navigator.geolocation && <div className="sm:col-span-2"><Button busy={locate.busy} onClick={locate.run}><LocateFixed size={18} aria-hidden="true" /> Use my live location</Button><p className="mt-1.5 text-soft">Then check it and add your flat or house number.</p>{locate.error && <Notice tone="error" className="mt-2">{locate.error}</Notice>}</div>}
      <Field className="sm:col-span-2" label="Street address" autoComplete="street-address" placeholder="12 Hill Road, Bandra West" minLength={4} maxLength={200} {...bind('address')} onChange={(event) => onChange({ ...value, address: event.target.value })} />
      <Field label="City" autoComplete="address-level2" maxLength={80} {...bind('city')} />
      <Field label="PIN code" autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} title="Six digits, like 400050" {...bind('postalCode')} onChange={(event) => onChange({ ...value, postalCode: event.target.value })} />
      <PinPicker className="sm:col-span-2" value={value.at} onChange={(at) => onChange({ ...value, at })} />
    </div>
  );
}
