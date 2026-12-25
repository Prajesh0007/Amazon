import { useEffect, useState } from 'react';
import { awayText } from '../lib/distance';
import { useRequestKey } from '../lib/requestKey';
import { ArrowUpDown, LocateFixed } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import BookingOffer from '../components/BookingOffer';
import { useBookingOffer } from '../lib/bookingOffer';
import PlacePicker from '../components/PlacePicker';
import Rush from '../components/Rush';
import RideMap from '../components/RideMap';
import SignInGate from '../components/SignInGate';
import { Button, Field, Notice, Status } from '../components/ui';
import { Link } from '../components/Link';
import { dayAndTime, inr, plural } from '../lib/format';
import { useAction, useApi, useInterval, useNow, useTitle } from '../lib/hooks';
import { PLACES } from '../lib/places';
import { serviceById } from '../lib/services';
import useAuthStore from '../store/useAuthStore';
import Scene from '../three/Scene';

const RUNNING = ['Pending', 'Confirmed', 'Arriving', 'In-Progress'];
const NOTES = {
  Pending: 'Looking for a captain nearby. This page updates by itself.',
  Confirmed: 'A captain has taken your ride.',
  Arriving: 'Your captain is on the way to the pickup.',
  'In-Progress': 'You are on your way. Pay in cash when you arrive.',
};

/** Keeps the drop-off as Home, Work or anything else, or forgets it. */
function SavePlace({ place, saved }) {
  const [name, setName] = useState(null);
  const setUser = (user) => useAuthStore.setState({ user });
  const kept = saved.find((other) => other.address === place.address);
  const save = useAction(async () => setUser((await api.post('/auth/places', { name, address: place.address, lat: place.lat, lng: place.lng })).data.user));
  const forget = useAction(async () => setUser((await api.delete(`/auth/places/${kept._id}`)).data.user));
  if (kept) return <button type="button" className="link justify-self-start" disabled={forget.busy} onClick={forget.run}>Forget {kept.name}</button>;
  if (name === null) return <button type="button" className="link justify-self-start" onClick={() => setName('Home')}>Save this drop-off for next time</button>;
  return (
    <div>
      <div className="flex items-end gap-2"><Field className="min-w-0 flex-1" label="Call it" maxLength={30} value={name} onChange={(event) => setName(event.target.value)} /><Button busy={save.busy} disabled={name.trim().length < 2} onClick={save.run}>Save</Button></div>
      {save.error && <Notice tone="error" className="mt-2">{save.error}</Notice>}
    </div>
  );
}

/** What a time field on this device understands. */
const localTime = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const STARTED = ['Arriving', 'In-Progress'];

function CurrentRide({ ride, onChange }) {
  const now = useNow();
  const share = useAction(async () => {
    const { code } = (await api.post(`/bookings/${ride._id}/share`)).data;
    const link = { title: 'Follow my ride', url: `${window.location.origin}/trip/${code}` };
    if (navigator.share) return navigator.share(link).catch(() => {});
    await navigator.clipboard.writeText(link.url);
    return toast.success('Link copied. Whoever opens it can follow until you arrive.');
  });
  const cancel = useAction(async () => {
    await api.post(`/bookings/${ride._id}/cancel`);
    toast('Ride cancelled');
    onChange();
  });
  return (
    <div className="block-card p-5">
      <Status value={ride.status} />
      <h2 className="mt-1 text-2xl">{ride.rentHours ? `${ride.serviceName} for ${plural(ride.rentHours, 'hour')}` : `${ride.serviceName} to ${ride.dropLocation.address}`}</h2>
      <p className="mt-1 text-soft">From {ride.pickupLocation.address}, {ride.distanceKm} km</p>
      {ride.stops?.length > 0 && <p className="text-soft">Stops at {ride.stops.map((stop) => stop.address).join(' and ')}</p>}
      <p className="mt-3">{NOTES[ride.status]}</p>
      {ride.captain && <p className="mt-2">Your captain is <strong>{ride.captain.name}</strong>{ride.captain.numRatings > 0 && `, rated ${ride.captain.rating.toFixed(1)}`}{ride.captain.phone && <>, <a className="link" href={`tel:${ride.captain.phone}`}>{ride.captain.phone}</a></>}.</p>}
      {ride.pin && ['Confirmed', 'Arriving'].includes(ride.status) && <p className="stage mt-3 rounded-[10px] px-4 py-3">Tell your captain this PIN when you get in: <strong className="ml-1 text-2xl tracking-[0.18em] tabular-nums">{ride.pin}</strong></p>}
      {ride.captainAt && <p className="mt-3 text-soft">The dot on the map is your captain, seen {dayAndTime(ride.captainAt.at)}. {awayText(ride.captainAt, ride.status === 'Arriving' ? ride.pickupLocation : ride.rentHours ? null : ride.dropLocation)}</p>}
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="font-semibold text-2xl tabular-nums">{inr(ride.totalPrice)}</p>
        {(['Pending', 'Confirmed'].includes(ride.status) || (ride.status === 'Arriving' && now - Date.parse(ride.statusHistory.at(-1).at) > 10 * 60_000)) && <Button hold busy={cancel.busy} onClick={cancel.run}>Cancel ride</Button>}
      </div>
      {cancel.error && <Notice tone="error" className="mt-3">{cancel.error}</Notice>}
      {ride.captain && <div className="mt-4 flex flex-wrap gap-2 border-t pt-4"><Button small busy={share.busy} onClick={share.run}>Share this trip</Button><a className="btn btn-sm !border-brick font-semibold text-brick" href="tel:112">Emergency, call 112</a></div>}
      {share.error && <Notice tone="error" className="mt-3">{share.error}</Notice>}
    </div>
  );
}

export default function RideHub() {
  useTitle('Rides');
  const user = useAuthStore((state) => state.user);
  const [trip, setTrip] = useState({ pickup: PLACES[1], drop: PLACES[0] });
  const [field, setField] = useState('drop');
  const [quote, setQuote] = useState({ key: '', data: null, error: null });
  const [kind, setKind] = useState('Auto');
  const { pickup, drop, stops = [], rentHours } = trip;
  const setStops = (next) => setTrip({ ...trip, stops: next });

  const bookings = useApi(user ? '/bookings' : null);
  const ride = user ? bookings.data?.find((b) => b.bookingType === 'Ride' && RUNNING.includes(b.status) && (!b.later || STARTED.includes(b.status))) : null;
  const upcoming = bookings.data?.filter((b) => b.later && ['Pending', 'Confirmed'].includes(b.status)) || [];
  const [when, setWhen] = useState(''); // Empty means now.
  const [range] = useState(() => [localTime(Date.now() + 45 * 60_000), localTime(Date.now() + 7 * 86_400_000)]);
  useInterval(bookings.reload, ride ? 5000 : null);
  // Captains waiting near the pickup, like dots on a street.
  const near = useApi(!ride && pickup ? '/bookings/captains' : null, { lat: pickup?.lat, lng: pickup?.lng });
  useInterval(near.reload, !ride && pickup ? 15_000 : null);

  const chosenStops = stops.filter(Boolean);
  const key = pickup && (drop || rentHours) ? JSON.stringify(rentHours ? { pickup, rentHours } : { pickup, drop, stops: chosenStops }) : '';
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    api
      .post('/bookings/ride-quote', JSON.parse(key), { signal: controller.signal })
      .then(({ data }) => setQuote({ key, data, error: null }))
      .catch((error) => !controller.signal.aborted && setQuote({ key, data: null, error: messageFrom(error) }));
    return () => controller.abort();
  }, [key]);
  const fresh = quote.key === key;
  const options = quote.data?.options || [];
  const chosen = options.find((option) => option.category === kind) || options[0];

  // A spot pressed on the map gets its real name as soon as the map service answers.
  const name = async ({ lat, lng }) => {
    const { data } = await api.get('/bookings/place-name', { params: { lat, lng } }).catch(() => ({ data: {} }));
    const named = (spot) => (data.address && spot?.lat === lat && spot.lng === lng ? { ...spot, address: data.address } : spot);
    setTrip((old) => ({ ...old, pickup: named(old.pickup), drop: named(old.drop), stops: old.stops?.map(named) }));
  };
  const place = (value) => {
    name(value);
    if (typeof field === 'number') return setTrip((old) => ({ ...old, stops: old.stops.map((stop, i) => (i === field ? value : stop)) }));
    setTrip((old) => ({ ...old, [field]: value }));
    return setField(field === 'pickup' ? 'drop' : 'pickup');
  };
  const locate = () => {
    if (!navigator.geolocation) return toast.error('This browser cannot share a location. Type where you are instead.');
    return navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude: lat, longitude: lng } }) => {
        setTrip((old) => ({ ...old, pickup: { address: 'My location', lat, lng } }));
        name({ lat, lng });
      },
      () => toast.error('Your location is not available. Type where you are instead.'),
      { timeout: 8000 },
    );
  };

  const offer = useBookingOffer('Ride', chosen?.fare || 0);
  const request = useRequestKey();
  const book = useAction(async () => {
    await api.post('/bookings/ride', request.sign({ service: chosen._id, ...JSON.parse(key), expectedTotal: chosen.fare - offer.discount, code: offer.code, scheduledFor: when ? new Date(when).toISOString() : undefined }));
    request.done();
    toast.success(when ? `Booked for ${dayAndTime(when)}` : 'Ride requested');
    setWhen('');
    bookings.reload();
  });

  return (
    <div data-hue="Ride">
      <div className="wrap pb-7 pt-10"><h1 className="text-[2.9rem] leading-[1.02] sm:text-7xl">{serviceById('Ride').shop}</h1><p className="mt-3 font-display text-2xl sm:text-3xl">Where are you going?</p></div>
      <div className="wrap grid items-start gap-6 lg:grid-cols-[minmax(0,27rem)_1fr]">
        <div className="grid gap-5">
          {ride ? (
            <CurrentRide ride={ride} onChange={bookings.reload} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of trip">
                <button type="button" className="chip" aria-pressed={!rentHours} onClick={() => setTrip({ ...trip, rentHours: undefined })}>To a place</button>
                <button type="button" className="chip" aria-pressed={Boolean(rentHours)} onClick={() => setTrip({ ...trip, rentHours: rentHours || 2 })}>By the hour</button>
              </div>
              <div className="block-card grid gap-3 p-4 sm:p-5">
                <PlacePicker saved={user?.places || []} label="Pickup" letter="A" value={pickup} exclude={drop} active={field === 'pickup'} onFocus={() => setField('pickup')} onChange={(value) => setTrip({ ...trip, pickup: value })} />
                <div className="flex flex-wrap gap-2">
                  <Button small onClick={locate}><LocateFixed size={17} aria-hidden="true" /> Use my location</Button>
                  <Button small disabled={Boolean(rentHours)} onClick={() => setTrip({ ...trip, pickup: drop, drop: pickup, stops: [...stops].reverse() })}><ArrowUpDown size={17} aria-hidden="true" /> Swap</Button>
                </div>
                {rentHours ? <Field label="For how long?" hint="The vehicle and its captain stay with you. Go anywhere, 10 km for each hour.">{(control) => <select {...control} className="input" value={rentHours} onChange={(event) => setTrip({ ...trip, rentHours: Number(event.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{plural(n, 'hour')}</option>)}</select>}</Field> : <>
                {stops.map((stop, i) => <div key={i} className="flex items-end gap-2"><div className="min-w-0 flex-1"><PlacePicker saved={user?.places || []} label="Stop" letter={i + 1} value={stop} onFocus={() => setField(i)} active={field === i} onChange={(value) => setStops(stops.map((old, at) => (at === i ? value : old)))} /></div><Button small onClick={() => { setStops(stops.filter((_, at) => at !== i)); setField('drop'); }}>Remove</Button></div>)}
                {stops.length < 3 && <button type="button" className="link justify-self-start" onClick={() => { setStops([...stops, null]); setField(stops.length); }}>Add a stop on the way</button>}
                <PlacePicker saved={user?.places || []} label="Drop-off" letter="B" value={drop} exclude={pickup} active={field === 'drop'} onFocus={() => setField('drop')} onChange={(value) => setTrip({ ...trip, drop: value })} />
                {user && drop && <SavePlace key={drop.address} place={drop} saved={user.places || []} />}
                <p className="text-soft">Or tap the map to set the {field === 'pickup' ? 'pickup' : field === 'drop' ? 'drop-off' : 'stop'}.</p>
                </>}
              </div>

              {fresh && quote.error && <Notice tone="error">{quote.error}</Notice>}
              {!key && <Notice>Choose both places to see fares.</Notice>}
              {options.length > 0 && key && !(fresh && quote.error) && (
                <fieldset className={`arrives grid gap-2 ${fresh ? '' : 'opacity-50'}`}>
                  <legend className="mb-2 font-display text-xl">{rentHours ? `${plural(rentHours, 'hour')}, up to ${quote.data.distanceKm} km` : `${quote.data.distanceKm} km by road`}</legend>
                  {options.map((option) => (
                    <label key={option._id} className={`flex cursor-pointer items-center gap-3 rounded-[12px] border bg-paper px-4 py-2.5 has-focus-visible:outline-3 has-focus-visible:outline-hue ${option === chosen ? 'border-hue ring-1 ring-hue' : 'hover:border-edge'}`}>
                      <input type="radio" name="vehicle" className="size-4 accent-[var(--hue)]" checked={option === chosen} onChange={() => setKind(option.category)} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-lg leading-tight">{option.name}</span>
                        <span className="text-soft">{option.maxGuests === 1 ? '1 seat' : `${option.maxGuests} seats`}, about {option.timeToDeliver} away</span>
                      </span>
                      <span className="font-semibold text-xl tabular-nums">{inr(option.fare)}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {chosen && key && fresh && !quote.error && (
                <>
                <div>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="When">
                    <button type="button" className="chip" aria-pressed={!when} onClick={() => setWhen('')}>Now</button>
                    <button type="button" className="chip" aria-pressed={Boolean(when)} onClick={() => setWhen(when || localTime(Date.now() + 86_400_000).replace(/\d\d$/, '00'))}>Later</button>
                  </div>
                  {when && <Field className="mt-3" label="Pick me up at" type="datetime-local" required min={range[0]} max={range[1]} value={when} onChange={(event) => setWhen(event.target.value)} />}
                </div>
                <Rush rush={chosen.rush} />
                <BookingOffer offers={offer.offers} price={chosen.fare} />
                <SignInGate action="book a ride">
                  <Button hold variant="primary" busy={book.busy} onClick={book.run}>Book {chosen.name} for {inr(chosen.fare - offer.discount)}</Button>
                </SignInGate>
                </>
              )}
              {book.error && <Notice tone="error">{book.error}</Notice>}
            </>
          )}
          {upcoming.length > 0 && (
            <section className="block-card p-5">
              <h2 className="mb-1 text-2xl">Booked for later</h2>
              <ul className="divide-y">{upcoming.map((b) => <li key={b._id} className="py-2.5"><strong>{dayAndTime(b.scheduledFor)}</strong><span className="block text-soft">{b.rentHours ? `${b.serviceName} for ${plural(b.rentHours, 'hour')}` : `${b.serviceName} to ${b.dropLocation.address}`}{b.captain ? `, with ${b.captain.name}` : ''}</span></li>)}</ul>
              <Link to="/orders?tab=bookings" className="link">Change or cancel</Link>
            </section>
          )}
        </div>

        <div className="grid gap-5 lg:sticky lg:top-24">
          <div className="block-card h-72 overflow-hidden sm:h-96"><RideMap pickup={ride?.pickupLocation || pickup} drop={ride ? (ride.rentHours ? null : ride.dropLocation) : rentHours ? null : drop} stops={ride ? ride.stops : rentHours ? [] : chosenStops} car={ride?.captainAt} others={ride ? [] : near.data || []} onPick={ride ? undefined : ({ lat, lng }) => place({ address: `Map pin near ${lat.toFixed(3)}, ${lng.toFixed(3)}`, lat, lng })} /></div>
          {!ride && near.data?.length > 0 && <p className="text-soft">{plural(near.data.length, 'captain')} waiting near your pickup.</p>}
          <div className="stage overflow-hidden rounded-[22px]">
            <Scene scene="vehicle" id={ride ? ride.serviceName : chosen?.category || kind} className="h-56 sm:h-64" />
          </div>
        </div>
      </div>
    </div>
  );
}
