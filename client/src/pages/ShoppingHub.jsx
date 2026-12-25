import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Deals from '../components/Deals';
import Offers from '../components/Offers';
import BuyAgain from '../components/BuyAgain';
import ProductRow from '../components/ProductRow';
import RecentlyViewed from '../components/RecentlyViewed';
import { useTitle } from '../lib/hooks';

export default function ShoppingHub() {
  useTitle('Shopping');
  return (
    <div data-hue="Shopping">
      <HubHero id="Shopping" title="The shopping centre" text="Electronics, clothes, sports kit and things for the home. Open any item to compare it with another one side by side." />
      <Sheet>
        <Offers serviceType="Shopping" />
        <Deals serviceType="Shopping" />
        <ProductRow title="Popular in the shopping centre" params={{ serviceType: 'Shopping', bestSeller: 1, limit: 8 }} />
        <BuyAgain serviceType="Shopping" />
        <Catalogue serviceType="Shopping" brands />
        <RecentlyViewed />
      </Sheet>
    </div>
  );
}
