import { useEffect, useState } from 'react';
import { MapPin, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import { DailySales, Figures } from '../components/charts';
import RideMap from '../components/RideMap';
import { Button, Empty, Field, Loading, Notice, PageHead, Status } from '../components/ui';
import { dayAndTime, inr, plural } from '../lib/format';
import Statement from '../components/Statement';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';
import Scene from '../three/Scene';

const NEXT = { Ride: { Confirmed: 'I am on my way', Arriving: 'Passenger picked up', 'In-Progress': 'Trip finished' }, HomeService: { Confirmed: 'I am on my way', Arriving: 'Start the work', 'In-Progress': 'Work finished' } };
const directions = (place) => `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=16/${place.lat}/${place.lng}`;

/** Sends the captain's place every ten seconds or so, while the job is under way and they agreed to share it. */
function useSharing(job, on) {
  const [problem, setProblem] = useState(null);
  useEffect(() => {
    if (!on) return undefined;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(({ coords }) => {
      if (Date.now() - last < 10_000) return;
      last = Date.now();
      api.put(`/captain/jobs/${job}/location`, { lat: coords.latitude, lng: coords.longitude }).catch(() => {});
    }, () => setProblem('Your phone did not share its location. Check its settings.'), { enableHighAccuracy: true });
    return () => navigator.geolocation.clearWatch(watch);
  }, [job, on]);
  return problem;
}

const way = (job) => (job.rentHours ? `${job.from}, for ${plural(job.rentHours, 'hour')}` : `${job.from} to ${job.to}, ${job.distanceKm} km${job.stops?.length ? `. Stops at ${job.stops.join(' and ')}` : ''}`);

function CurrentJob({ job, onChange }) {
  const parts = useApi(job.bookingType === 'HomeService' && job.status === 'In-Progress' ? '/bookings/parts' : null, { skill: job.skill }).data || [];
  const [pin, setPin] = useState('');
  const [sharing, setSharing] = useState(false);
  const started = ['Arriving', 'In-Progress'].includes(job.status);
  const problem = useSharing(job._id, sharing && started);
  const asksPin = job.needsPin && job.status === 'Arriving';
  const advance = useAction(async () => {
    const { data } = await api.post(`/captain/jobs/${job._id}/advance`, asksPin ? { pin } : {});
    if (data.status === 'Completed') toast.success(`Done. You earned ${inr(data.payout)}`);
    onChange();
  });
  const release = useAction(async () => {
    await api.post(`/captain/jobs/${job._id}/release`);
    toast('Given back. Someone else can take it.');
    onChange();
  });
  const [extra, setExtra] = useState({ what: '', price: '' });
  const ask = useAction(async () => {
    await api.post(`/captain/jobs/${job._id}/extras`, { what: extra.what, price: Number(extra.price) });
    setExtra({ what: '', price: '' });
    toast.success('Asked. It is added once they say yes.');
    onChange();
  });
  const ride = job.bookingType === 'Ride';
  return (
    <li className="block-card overflow-hidden">
      {ride && <div className="h-56"><RideMap pickup={job.pickupLocation} drop={job.rentHours ? null : job.dropLocation} /></div>}
      <div className="p-5">
        <Status value={job.status} />
        <h3 className="mt-1 text-2xl">{job.serviceName} for {job.customer}</h3>
        {job.scheduledFor && ride && <p className="font-semibold">Pick up at {dayAndTime(job.scheduledFor)}</p>}
        {job.problem && <p className="mt-1">“{job.problem}”</p>}
        {job.photos?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{job.photos.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`The problem, photo ${i + 1}`} className="size-24 rounded-[10px] object-cover" /></a>)}</div>}
        {job.isRedo && <p className="font-semibold text-hue">Free visit under the guarantee. There is nothing to collect.</p>}
        {ride ? <p className="text-soft">{way(job)}</p> : <p className="text-soft">{dayAndTime(job.scheduledFor)}, {job.address}</p>}
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {job.phone && <a className="link inline-flex items-center gap-1.5" href={`tel:${job.phone}`}><Phone size={17} aria-hidden="true" /> {job.phone}</a>}
          {ride && <a className="link inline-flex items-center gap-1.5" target="_blank" rel="noreferrer" href={directions(job.status === 'In-Progress' ? job.dropLocation : job.pickupLocation)}><MapPin size={17} aria-hidden="true" /> Open {job.status === 'In-Progress' ? 'drop-off' : 'pickup'} map</a>}
        </div>
        {started && navigator.geolocation && <label className="mt-3 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={sharing} onChange={(event) => setSharing(event.target.checked)} /> Show {job.customer} where I am</label>}
        {problem && sharing && <Notice tone="error" className="mt-3">{problem}</Notice>}
        {asksPin && <Field className="mt-3 max-w-40" label="Customer's PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />}
        {job.extras?.length > 0 && <ul className="mt-3">{job.extras.map((row) => <li key={row._id}>{row.what}, {inr(row.price)}: <strong>{{ asked: 'waiting for an answer', agreed: 'added', refused: 'they said no' }[row.state]}</strong></li>)}</ul>}
        {(!ride || job.rentHours) && job.status === 'In-Progress' && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); ask.run(); }}><Field className="min-w-40 flex-1" list={`parts-${job._id}`} label="Extra part or work" required minLength={3} maxLength={80} value={extra.what} onChange={(event) => { const part = parts.find(({ name }) => name === event.target.value); setExtra({ what: event.target.value, price: part ? String(part.price) : extra.price }); }} /><datalist id={`parts-${job._id}`}>{parts.map(({ name, price }) => <option key={name} value={name}>{inr(price)}</option>)}</datalist><Field className="w-28" label="Rupees" type="number" required min="1" max="20000" value={extra.price} onChange={(event) => setExtra({ ...extra, price: event.target.value })} /><Button type="submit" busy={ask.busy}>Ask</Button></form>}
        {(advance.error || ask.error || release.error) && <Notice tone="error" className="mt-3">{advance.error || ask.error || release.error}</Notice>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p><span className="font-semibold text-2xl tabular-nums">{inr(job.payout)}</span> <span className="text-soft">for you, collect {inr(job.collect)}</span></p>
          {['Confirmed', 'Arriving'].includes(job.status) && <Button busy={release.busy} onClick={release.run}>I cannot come</Button>}
          <Button variant="primary" busy={advance.busy} disabled={asksPin && pin.length < 4} onClick={advance.run}>{NEXT[job.bookingType][job.status]}</Button>
        </div>
      </div>
    </li>
  );
}

/** Shares where they wait, so rides close by come to them first. Off until they ask, and off again when they leave the page. */
function useWaitingPlace(onDuty, onSent) {
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState(null);
  const active = on && onDuty;
  useEffect(() => {
    if (!active) return undefined;
    const send = () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => api.put('/captain/place', { place: { lat: coords.latitude, lng: coords.longitude } }).then(onSent).catch(() => {}),
      () => setProblem('Your phone did not share its location. Check its settings.'),
      { timeout: 10_000 },
    );
    send();
    const timer = setInterval(send, 5 * 60_000);
    return () => {
      clearInterval(timer);
      api.put('/captain/place', { place: null }).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return { on, problem: active ? problem : null, toggle: () => { setProblem(null); setOn(!on); } };
}

export default function CaptainDashboard() {
  useTitle('Captain desk');
  const summary = useApi('/captain/summary');
  const jobs = useApi('/captain/jobs');
  const [taking, setTaking] = useState(null);
  const onDuty = summary.data?.onDuty;
  const refresh = () => {
    summary.reload();
    jobs.reload();
  };
  useInterval(jobs.reload, onDuty ? 10000 : null);
  const payouts = useApi('/captain/payouts');
  const waiting = useWaitingPlace(onDuty, jobs.reload);

  const duty = useAction(async () => {
    await api.put('/captain/duty', { onDuty: !onDuty });
    refresh();
  });
  const accept = async (job) => {
    setTaking(job._id);
    try {
      await api.post(`/captain/jobs/${job._id}/accept`);
      toast.success('Job accepted');
    } catch (error) {
      toast.error(messageFrom(error));
    }
    setTaking(null);
    refresh();
  };

  const problem = summary.error || jobs.error;
  if (!summary.data || !jobs.data) return problem ? <div className="wrap py-8"><Notice tone="error">{problem}</Notice></div> : <Loading />;
  const { mine, open } = jobs.data;

  return (
    <div data-hue="Ride" className="wrap py-8">
      <PageHead title="Captain desk" scene={{ scene: 'vehicle', id: 'Taxi' }} action={<Button variant={onDuty ? 'plain' : 'primary'} busy={duty.busy} onClick={duty.run}>{onDuty ? 'Go off duty' : 'Go on duty'}</Button>}>
        {onDuty ? 'You are on duty. New jobs appear here by themselves.' : 'You are off duty and will not see new jobs.'}
      </PageHead>
      {duty.error && <Notice tone="error" className="mb-5">{duty.error}</Notice>}
      <Figures items={[{ name: 'Earned today', value: summary.data.earningsToday, money: true }, { name: 'Earned in total', value: summary.data.earnings, money: true }, { name: 'Jobs finished', value: summary.data.completedJobs }, { name: 'Your rating', value: summary.data.rating, decimals: 1, note: summary.data.numRatings ? `from ${summary.data.numRatings}` : 'No ratings yet' }]} />
      <div className="mt-6"><DailySales days={summary.data.daily} title="Your earnings in the last 7 days" series={[['earned', 'Earned']]} /></div>

      {mine.length > 0 && <section className="mt-8"><h2 className="mb-3 text-3xl">Your jobs</h2><ul className="arrives grid items-start gap-5 lg:grid-cols-2">{mine.map((job) => <CurrentJob key={job._id} job={job} onChange={refresh} />)}</ul></section>}

      <section className="mt-8">
        <h2 className="mb-3 text-3xl">Open jobs</h2>
        {onDuty && navigator.geolocation && <label className="mb-4 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={waiting.on} onChange={waiting.toggle} /> Use my location to see rides close by first</label>}
        {waiting.problem && <Notice tone="error" className="mb-4">{waiting.problem}</Notice>}
        {!onDuty && <Empty title="Off duty" picture={<Scene scene="vehicle" id="Auto" className="h-44 w-72 max-w-full" />}>Go on duty to see rides and home visits near you.</Empty>}
        {onDuty && open.length === 0 && <Empty title="No jobs right now" picture={<Scene scene="vehicle" id="Sedan" className="h-44 w-72 max-w-full" />}>Keep this page open. It checks again every 10 seconds.</Empty>}
        <ul className="roll grid gap-4 md:grid-cols-2">
          {open.map((job) => (
            <li key={job._id} data-hue={job.bookingType} className="block-card flex flex-wrap items-end justify-between gap-4 p-5">
              <div className="min-w-0 flex-1 basis-56">
                <h3 className="text-xl">{job.serviceName}</h3>
                {job.askedForYou && <p className="font-semibold text-hue">They asked for you</p>}
                {job.bookingType === 'Ride' ? <p className="text-soft">{job.scheduledFor && <strong className="block text-ink">{dayAndTime(job.scheduledFor)}</strong>}{way(job)}{job.awayKm !== undefined && <strong className="block text-ink">{job.awayKm} km from you</strong>}</p> : <p className="text-soft">{dayAndTime(job.scheduledFor)}{job.area && `, ${job.area}`}</p>}
                <p className="mt-1 font-semibold text-2xl tabular-nums">{inr(job.payout)}</p>
              </div>
              <Button busy={taking === job._id} disabled={Boolean(taking)} onClick={() => accept(job)}>Accept<span className="sr-only"> {job.serviceName}</span></Button>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-8">
        <h2 className="mb-1 text-3xl">Your weeks</h2>
        <p className="mb-3 text-soft">You keep the cash customers pay you and hand over the town's fifth of it.</p>
        {payouts.data && <Statement weeks={payouts.data} />}
      </section>
    </div>
  );
}
