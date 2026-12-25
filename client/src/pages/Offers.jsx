import { useState } from 'react';
import Deals from '../components/Deals';
import Offers from '../components/Offers';
import { PageHead } from '../components/ui';
import { useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';

export default function OffersPage() {
  useTitle('Offers');
  const [only, setOnly] = useState('');
  return (
    <div className="pb-10">
      <div className="wrap pt-8"><PageHead title="All offers">Press Use, and the code is filled in for you when you pay or book. Each code works once.</PageHead>
        <div className="scroll-row" role="group" aria-label="Shop"><button type="button" className="chip !min-h-12" aria-pressed={!only} onClick={() => setOnly('')}>Every shop</button>{SERVICES.map(({ id, name, icon: Icon }) => <button key={id} type="button" data-hue={id} className="chip !min-h-12" aria-pressed={only === id} onClick={() => setOnly(id)}><Icon size={19} aria-hidden="true" />{name}</button>)}</div>
      </div>
      <Offers all serviceType={only} />
      {['', 'Shopping', 'Grocery'].includes(only) && ['Shopping', 'Grocery'].filter((id) => !only || id === only).map((id) => <Deals key={id} serviceType={id} />)}
    </div>
  );
}
