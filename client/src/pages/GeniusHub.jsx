import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Offers from '../components/Offers';
import HubHero, { Sheet } from '../components/HubHero';
import { Button, Dialog, Empty, Notice, Photo, Skeleton, Stars } from '../components/ui';
import VisitForm from '../components/VisitForm';
import { inr, photoAt } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';

export default function GeniusHub() {
  useTitle('Home help');
  const [params, setParams] = useSearchParams();
  const [booking, setBooking] = useState(null);
  const { data, error, reload } = useApi('/products', { serviceType: 'HomeService', limit: 48, sort: 'price-low' });
  const category = params.get('category') || '';
  const categories = [...new Set(data?.products.map((service) => service.category))].sort();
  const shown = category ? [category] : categories;

  return (
    <div data-hue="HomeService">
      <HubHero id="HomeService" title="Something needs fixing?" text="Plumbers, electricians, cleaners and stylists who come to you. Choose the job, then an hour that suits you.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of job">
          <button type="button" className="chip" aria-pressed={!category} onClick={() => setParams({}, { replace: true, preventScrollReset: true })}>Everything</button>
          {categories.map((name) => <button key={name} type="button" className="chip" aria-pressed={category === name} onClick={() => setParams({ category: name }, { replace: true, preventScrollReset: true })}>{name}</button>)}
        </div>
      </HubHero>

      <Sheet>
        <Offers serviceType="HomeService" />
        <div className="wrap mt-8 grid gap-10">
          {error && <Notice tone="error"><p>{error}</p><Button small className="mt-2" onClick={reload}>Try again</Button></Notice>}
          {!data && !error && [1, 2].map((n) => <Skeleton key={n} className="h-56" />)}
          {data && !shown.some((name) => categories.includes(name)) && <Empty title="No jobs of that kind" action={<Button variant="primary" onClick={() => setParams({})}>Show every job</Button>} />}
          {data && shown.filter((name) => categories.includes(name)).map((name) => (
            <section key={name}>
              <h2 className="mb-3 text-3xl">{name}</h2>
              <ul className="roll grid gap-4 lg:grid-cols-2">
                {data.products.filter((service) => service.category === name).map((service) => (
                  <li key={service._id} className="block-card flex gap-4 p-3 sm:p-4">
                    <Photo src={photoAt(service.images?.[0], 300)} className="size-24 flex-none rounded-[10px] sm:size-32" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <h3 className="text-xl leading-tight">{service.name}</h3>
                      <p className="mt-0.5 text-soft">{service.description}</p>
                      {service.numReviews > 0 && <Stars rating={service.rating} count={service.numReviews} />}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                        <p className="font-semibold text-xl tabular-nums">{inr(service.price)}</p>
                        <Button small variant="primary" onClick={() => setBooking(service)} aria-label={`Book ${service.name}`}>Book a visit</Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      </Sheet>
      {booking && <Dialog title={booking.name} onClose={() => setBooking(null)}><VisitForm service={booking} onDone={() => setBooking(null)} /></Dialog>}
    </div>
  );
}
