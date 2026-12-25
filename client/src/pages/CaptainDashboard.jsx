import { useEffect, useRef, useState } from 'react';
import { MapPin, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { messageFrom } from '../api/apiClient';
import { DailySales, Figures } from '../components/charts';
import { Arrival, Delivery } from '../components/Deliveries';
import JobTicket from '../components/JobTicket';
import LiveOrdersMap from '../components/LiveOrdersMap';
import RideMap from '../components/RideMap';
import ShareWhere from '../components/ShareWhere';
import { Button, Empty, Field, Loading, Notice, Status } from '../components/ui';
import { dayAndTime, inr, plural } from '../lib/format';
import Statement from '../components/Statement';
import { useAction, useApi, useInterval, useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import { CARRIES, isTrade } from '../lib/skills';
import Scene from '../three/Scene';

const NEXT = { Ride: { Confirmed: 'I am on my way', Arriving: 'Passenger picked up', 'In-Progress': 'Trip finished' }, HomeService: { Confirmed: 'I am on my way', Arriving: 'Start the work', 'In-Progress': 'Work finished' } };
const directions = (place) => `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=16/${place.lat}/${place.lng}`;

const way = (job) => (job.rentHours ? `${job.from}, for ${plural(job.rentHours, 'hour')}` : `${job.from} to ${job.to}, ${job.distanceKm} km${job.stops?.length ? `. Stops at ${job.stops.join(' and ')}` : ''}`);

function CurrentJob({ job, onChange }) {
  const parts = useApi(job.bookingType === 'HomeService' && job.status === 'In-Progress' ? '/bookings/parts' : null, { skill: job.skill }).data || [];
  const [pin, setPin] = useState('');
  const started = ['Arriving', 'In-Progress'].includes(job.status);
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
          {!ride && job.at && <a className="link inline-flex items-center gap-1.5" target="_blank" rel="noreferrer" href={directions(job.at)}><MapPin size={17} aria-hidden="true" /> Open their door on the map</a>}
          {ride && <a className="link inline-flex items-center gap-1.5" target="_blank" rel="noreferrer" href={directions(job.status === 'In-Progress' ? job.dropLocation : job.pickupLocation)}><MapPin size={17} aria-hidden="true" /> Open {job.status === 'In-Progress' ? 'drop-off' : 'pickup'} map</a>}
        </div>
        {started && <ShareWhere path={`/captain/jobs/${job._id}/location`} who={job.customer} />}
        {asksPin && <Field className="mt-3 max-w-40" label="Customer's PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />}
        {job.extras?.length > 0 && <ul className="mt-3">{job.extras.map((row) => <li key={row._id}>{row.what}, {inr(row.price)}: <strong>{{ asked: 'waiting for an answer', agreed: 'added', refused: 'they said no' }[row.state]}</strong></li>)}</ul>}
        {(!ride || job.rentHours) && job.status === 'In-Progress' && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); ask.run(); }}><Field className="min-w-40 flex-1" list={`parts-${job._id}`} label="Extra part or work" required minLength={3} maxLength={80} value={extra.what} onChange={(event) => { const part = parts.find(({ name }) => name === event.target.value); setExtra({ what: event.target.value, price: part ? String(part.price) : extra.price }); }} /><datalist id={`parts-${job._id}`}>{parts.map(({ name, price }) => <option key={name} value={name}>{inr(price)}</option>)}</datalist><Field className="w-28" label="Rupees" type="number" required min="1" max="20000" value={extra.price} onChange={(event) => setExtra({ ...extra, price: event.target.value })} /><Button type="submit" busy={ask.busy}>Ask</Button></form>}
        {(advance.error || ask.error || release.error) && <Notice tone="error" className="mt-3">{advance.error || ask.error || release.error}</Notice>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p><span className="font-semibold text-2xl tabular-nums">{inr(job.payout)}</span> <span className="text-soft">for you, collect {inr(job.collect)}</span></p>
          {['Confirmed', 'Arriving'].includes(job.status) && <Button hold busy={release.busy} onClick={release.run}>I cannot come</Button>}
          <Button hold variant="primary" busy={advance.busy} disabled={asksPin && pin.length < 4} onClick={advance.run}>{NEXT[job.bookingType][job.status]}</Button>
        </div>
      </div>
    </li>
  );
}

/** Shares where they are while on duty, so that work close by comes to them first. */
function useWaitingPlace(onDuty, onSent) {
  const [on, setOn] = useState(true); // Orders are matched by place, so it starts with the duty.
  const [problem, setProblem] = useState(null);
  const active = on && onDuty && Boolean(navigator.geolocation);
  useEffect(() => {
    if (!active) return undefined;
    const send = () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => api.put('/captain/place', { place: { lat: coords.latitude, lng: coords.longitude } }).then(() => { setProblem(null); onSent(); }).catch(() => {}),
      () => setProblem('Your phone did not share its location. Check its settings.'),
      { timeout: 10_000 },
    );
    send();
    const timer = setInterval(send, 60_000);
    return () => clearInterval(timer); // Going off duty makes the server forget it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return { on, problem: active ? problem : null, toggle: () => { setProblem(null); setOn(!on); if (on) api.put('/captain/place', { place: null }).then(onSent).catch(() => {}); } };
}

const DRIVES = { Ride: 'Taxi', HomeService: 'Van', ...Object.fromEntries(CARRIES.map(([service, , vehicle]) => [service, vehicle])) };

/** Everything live that this person may take, from every service, as one kind of ticket. */
const ticketsFrom = (jobs, drops) => [
  ...jobs.open.map((job) => ({
    cost: job.awayKm === undefined ? 60 : job.awayKm * 3, cell: job.cell, hex: job.hex, at: job.at,
    key: job._id, service: job.bookingType, title: job.serviceName, path: `/captain/jobs/${job._id}/accept`, pay: job.payout, note: job.askedForYou && 'They asked for you',
    from: job.bookingType === 'Ride' ? job.from : job.area, to: job.bookingType === 'Ride' && !job.rentHours && job.to,
    facts: [job.scheduledFor && dayAndTime(job.scheduledFor), job.rentHours ? `for ${plural(job.rentHours, 'hour')}` : job.distanceKm && `${job.distanceKm} km`, job.stops?.length > 0 && `stops at ${job.stops.join(' and ')}`, job.awayKm !== undefined && `${job.awayKm} km from you`],
  })),
  ...drops.open.map((order) => ({
    cost: order.cost, cell: order.cell, hex: order.hex, at: order.from.lat && order.from,
    key: order._id, service: order.kinds[0], title: `${order.from.name}`, path: `/deliveries/${order._id}/accept`, pay: order.pay, note: order.status === 'Packed' ? 'Ready to collect' : order.accepted ? 'Being packed' : 'Not accepted by the shop yet',
    from: order.from.address || order.from.name, to: order.area,
    facts: [plural(order.count, 'item'), order.extraKm !== undefined ? (order.extraKm < 0.5 ? 'on your way' : `${order.extraKm} km more on this trip`) : order.awayKm !== undefined && `${order.awayKm} km from you`, order.distanceKm && `${order.distanceKm} km`, order.tip > 0 && `${inr(order.tip)} tip`, order.online ? 'paid online' : `collect ${inr(order.collect)}`, order.slot && `wanted ${dayAndTime(order.slot)}`],
  })),
  ...drops.openStays.map((stay) => ({ key: stay._id, service: 'Stay', title: `Meet guests at ${stay.name}`, path: `/deliveries/stays/${stay._id}/accept`, pay: stay.pay, from: stay.place, facts: [dayAndTime(stay.checkIn).split(',')[0], plural(stay.guests, 'guest')] })),
];

export default function CaptainDashboard() {
  useTitle('Partner desk');
  const summary = useApi('/captain/summary');
  const jobs = useApi('/captain/jobs');
  const drops = useApi('/deliveries');
  const payouts = useApi('/captain/payouts');
  const [taking, setTaking] = useState(null);
  const [only, setOnly] = useState('');
  const onDuty = summary.data?.onDuty;
  const live = () => { jobs.reload(); drops.reload(); };
  const refresh = () => { summary.reload(); live(); };
  useInterval(live, onDuty ? 5000 : null);
  const waiting = useWaitingPlace(onDuty, live);
  const tickets = jobs.data && drops.data ? ticketsFrom(jobs.data, drops.data).sort((a, b) => (a.cost ?? 60) - (b.cost ?? 60)) : null;

  // Something new says so, for a phone lying on the counter.
  const known = useRef(null);
  useEffect(() => {
    if (!tickets) return;
    const fresh = known.current && tickets.filter(({ key }) => !known.current.has(key));
    known.current = new Set(tickets.map(({ key }) => key));
    if (fresh?.length) {
      navigator.vibrate?.([120, 60, 120]);
      toast(fresh.length === 1 ? `New: ${fresh[0].title}, ${inr(fresh[0].pay)}` : `${fresh.length} new orders`);
    }
  });

  const duty = useAction(async () => {
    await api.put('/captain/duty', { onDuty: !onDuty });
    known.current = null;
    refresh();
  });
  const accept = async (ticket) => {
    setTaking(ticket.key);
    try {
      await api.post(ticket.path);
      toast.success('It is yours');
    } catch (error) {
      toast.error(messageFrom(error));
    }
    setTaking(null);
    refresh();
  };

  const problem = summary.error || jobs.error || drops.error;
  if (!summary.data || !tickets) return problem ? <div className="wrap py-8"><Notice tone="error">{problem}</Notice></div> : <Loading />;
  const { skills, today, mine: orders, myStays } = drops.data;
  const does = SERVICES.filter(({ id }) => (id === 'Ride' ? skills.includes('Ride') : id === 'HomeService' ? skills.some((skill) => !/^Ride$|delivery|Stay/.test(skill)) : skills.includes(CARRIES.find(([service]) => service === id)[1])));
  const service = only || does[0]?.id || 'Ride';
  const shown = tickets.filter((ticket) => !only || ticket.service === only);
  const trade = skills.some(isTrade); // Home help is given its visits. Everyone else picks from what is near.
  const busyNow = jobs.data.mine.length + orders.length + myStays.length;

  return (
    <div data-hue={service} className="tinted pb-10">
      <section className="stage overflow-hidden">
        <div className="wrap grid items-center gap-x-8 md:grid-cols-[1fr_1.15fr]">
          <div className="relative z-10 grid justify-items-start gap-4 pt-10 md:py-14">
            <h1 className="text-[2.7rem] leading-[1.02] sm:text-6xl">{onDuty ? 'You are on duty' : 'Ready when you are'}</h1>
            <p className="max-w-[40ch] text-lg" role="status">{trade ? (onDuty ? 'Visits near you are given to you by themselves. Keep this page open.' : 'Go on duty and visits near you are given to you.') : onDuty ? (tickets.length ? `${plural(tickets.length, 'live order')} to choose from. Hold one to take it.` : 'Keep this page open. New orders appear here by themselves.') : 'Go on duty to see live orders and pick the ones you want.'}</p>
            <button type="button" role="switch" aria-checked={Boolean(onDuty)} disabled={duty.busy} onClick={duty.run} className="duty"><span className="duty-knob" aria-hidden="true" /><span>{onDuty ? 'On duty' : 'Off duty'}</span></button>
            {duty.error && <Notice tone="error">{duty.error}</Notice>}
          </div>
          <Scene key={DRIVES[service]} scene="vehicle" id={DRIVES[service]} className="h-60 sm:h-80 md:h-[25rem]" />
        </div>
      </section>

      <div className="wrap grid gap-9 pt-8">
        <Figures items={[{ name: 'Earned today', value: summary.data.earningsToday + today.earned, money: true }, { name: 'Delivered today', value: today.count }, { name: 'Rides and visits finished', value: summary.data.completedJobs }, { name: 'Your rating', value: summary.data.rating, decimals: 1, note: summary.data.numRatings ? `from ${plural(summary.data.numRatings, 'customer')}` : 'No ratings yet' }]} />

        {busyNow > 0 && (
          <section aria-labelledby="yours">
            <h2 id="yours" className="mb-3 text-3xl">You are doing these</h2>
            <ul className="arrives grid items-start gap-5 lg:grid-cols-2">
              {orders.map((order) => <Delivery key={order._id} order={order} onChange={refresh} />)}
              {myStays.map((stay) => <Arrival key={stay._id} stay={stay} onChange={refresh} />)}
              {jobs.data.mine.map((job) => <CurrentJob key={job._id} job={job} onChange={refresh} />)}
            </ul>
          </section>
        )}

        <section aria-labelledby="live">
          <h2 id="live" className="mb-3 flex items-center gap-3 text-3xl">{onDuty && <span className="live-dot" aria-hidden="true" />}{trade ? 'Visits nobody has yet' : 'Live orders near you'}</h2>
          {does.length > 1 && (
            <div className="scroll-row mb-5" role="group" aria-label="Kind of work">
              <button type="button" className="chip !min-h-12" aria-pressed={!only} onClick={() => setOnly('')}>All {tickets.length > 0 && <span className="tabular-nums">{tickets.length}</span>}</button>
              {does.map(({ id, name, icon: Icon }) => { const count = tickets.filter((ticket) => ticket.service === id).length; return <button key={id} type="button" data-hue={id} className="chip !min-h-12" aria-pressed={only === id} onClick={() => setOnly(only === id ? '' : id)}><Icon size={19} aria-hidden="true" />{name}{count > 0 && <span className="tabular-nums">{count}</span>}</button>; })}
            </div>
          )}
          {onDuty && navigator.geolocation && <label className="mb-4 flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" checked={waiting.on} onChange={waiting.toggle} /> {trade ? 'Use my location to get visits close by' : 'Use my location to see orders close by first'}</label>}
          {waiting.problem && <Notice tone="error" className="mb-4">{waiting.problem}</Notice>}
          {!onDuty && <Empty title="Off duty">Press the switch above to start.</Empty>}
          {onDuty && !trade && <LiveOrdersMap here={drops.data.here} tickets={shown} />}
          {onDuty && shown.length === 0 && <Empty title="Nothing to take right now">{trade ? 'You will get a notice when a visit is given to you.' : 'It looks again every 5 seconds.'}</Empty>}
          <ul className="tickets">{shown.map(({ key, path, ...ticket }) => <JobTicket key={key} {...ticket} busy={taking === key} disabled={Boolean(taking)} onAccept={() => accept({ key, path })} />)}</ul>
        </section>

        <DailySales days={summary.data.daily} title="Rides and visits in the last 7 days" series={[['earned', 'Earned']]} />
        <section>
          <h2 className="mb-1 text-3xl">Your weeks</h2>
          <p className="mb-3 text-soft">You keep your pay out of the cash customers give you and hand over the rest. Below zero is what you still owe the town.</p>
          {payouts.data && <Statement weeks={payouts.data} />}
        </section>
      </div>
    </div>
  );
}
