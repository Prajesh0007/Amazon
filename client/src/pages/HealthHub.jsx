import { useSearchParams } from 'react-router-dom';
import { Link } from '../components/Link';
import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Refills from '../components/Refills';
import { Notice } from '../components/ui';
import { useTitle } from '../lib/hooks';

const NEEDS = [['Fever and allergy', 'Medicine'], ['Vitamins and protein', 'Wellness'], ['Skin and teeth', 'Personal Care'], ['First aid', 'Devices']];

export default function HealthHub() {
  useTitle('Health');
  const [params] = useSearchParams();
  return (
    <div data-hue="Pharmacy">
      <HubHero id="Pharmacy" title="Look after yourself" text="Everyday health items that do not need a prescription.">
        <div className="flex flex-wrap gap-2">
          {NEEDS.map(([name, category]) => (
            <Link key={category} to={`/health-hub?category=${encodeURIComponent(category)}`} replace preventScrollReset viewTransition={false} className="chip" aria-current={params.get('category') === category ? 'page' : undefined}>{name}</Link>
          ))}
        </div>
      </HubHero>
      <Sheet>
        <Refills />
        <Catalogue serviceType="Pharmacy" search="Search health items" />
        <div className="wrap mt-8">
          <Notice>
            <p className="prose-width">Read the pack before you use any medicine. If you are pregnant, take other medicines, or feel no better after a few days, ask a doctor or pharmacist. In an emergency in India, call 112.</p>
          </Notice>
      </div>
      </Sheet>
    </div>
  );
}
