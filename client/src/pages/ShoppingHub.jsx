import Catalogue from '../components/Catalogue';
import HubHero from '../components/HubHero';
import RecentlyViewed from '../components/RecentlyViewed';
import { useTitle } from '../lib/hooks';

export default function ShoppingHub() {
  useTitle('Shopping');
  return (
    <div data-hue="Shopping">
      <HubHero id="Shopping" title="The shopping centre" text="Electronics, clothes, sports kit and things for the home. Open any item to compare it with another one side by side." />
      <Catalogue serviceType="Shopping" brands />
      <RecentlyViewed />
    </div>
  );
}
