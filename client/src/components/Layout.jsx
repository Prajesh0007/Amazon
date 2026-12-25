import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { Link } from './Link';
import { SERVICES } from '../lib/services';
import { siteAt } from '../lib/sites';
import useAppStore, { isDemo } from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import Navbar, { SkyBar } from './Navbar';
import SiteBar from './SiteBar';
import OldVersion from './OldVersion';
import ServiceHubHeader from './ServiceHubHeader';
import ShopBotChat from './ShopBotChat';

const FooterList = ({ title, links }) => (
  <div>
    <h2 className="mb-2 text-lg">{title}</h2>
    <ul className="grid gap-1.5">
      {links.map(([name, to]) => <li key={to}><Link to={to} className="text-soft hover:text-ink hover:underline">{name}</Link></li>)}
    </ul>
  </div>
);

/** The colour each page is steeped in. Shops use their own. */
const HUES = { '/wishlist': 'Stay', '/profile': 'Pharmacy', '/offers': 'Shopping', '/consumer-hub': 'HomeService', '/help': 'HomeService', '/login': 'Pharmacy', '/register': 'Pharmacy' };
const hueOf = (path) => SERVICES.find((service) => service.path === path)?.id || HUES[path];

export default function Layout() {
  const demo = useAppStore(isDemo);
  const { pathname, state } = useLocation();
  const site = siteAt(pathname, useAuthStore((store) => store.user?.role));
  return (
    <div data-hue={site?.hue || hueOf(pathname) || state?.product?.serviceType} className="tinted flex min-h-dvh flex-col">
      {/* Going back returns to where you were. A page opened afresh has no key of its own, so it goes by its address. */}
      <ScrollRestoration getKey={(place) => (place.key === 'default' ? place.pathname : place.key)} />
      <a href="#main" className="btn btn-primary fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to the page</a>
      <OldVersion />
      {demo && (
        <p role="status" className="bg-ink px-4 py-2 text-center text-haze">
          You are looking at sample items. Accounts, orders and bookings are switched off because the database is not connected.
        </p>
      )}
      {site ? <SiteBar site={site} /> : pathname === '/' ? <SkyBar /> : <><Navbar /><ServiceHubHeader /></>}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      {pathname !== '/' && !site && <footer className="relative z-[1] mt-20 border-t bg-paper">
        <div className="arrives wrap grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl">Amazon Clone</p>
            <p className="mt-2 max-w-sm text-soft">A student demo project. It is not connected to Amazon, nothing here is really for sale, and no payment is ever taken.</p>
            <p className="mt-2 max-w-sm text-soft">3D car: “<a className="link" href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" rel="noreferrer" target="_blank">Car Concept</a>” by Eric Chadwick, <a className="link" href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer" target="_blank">CC BY 4.0</a>, simplified and repainted.</p>
          </div>
          <FooterList title="Visit" links={SERVICES.map(({ name, path }) => [name, path])} />
          <FooterList title="You" links={[['Orders and bookings', '/orders'], ['Saved items', '/wishlist'], ['Your activity', '/consumer-hub'], ['Profile', '/profile'], ['Help', '/help']]} />
          <FooterList title="Work with us" links={[['Run a shop or restaurant', '/business'], ['Deliver, drive or repair', '/partners']]} />
        </div>
      </footer>}
      {!site && !['/', '/checkout'].includes(pathname) && <ShopBotChat /> /* It would cover the Place order button. */}
    </div>
  );
}
