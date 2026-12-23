import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { SERVICES } from '../lib/services';
import useAppStore, { isDemo } from '../store/useAppStore';
import Navbar from './Navbar';
import PageBoundary from './PageBoundary';
import ServiceHubHeader from './ServiceHubHeader';
import ShopBotChat from './ShopBotChat';
import { Loading } from './ui';

const FooterList = ({ title, links }) => (
  <div>
    <h2 className="mb-2 text-lg">{title}</h2>
    <ul className="grid gap-1.5">
      {links.map(([name, to]) => <li key={to}><Link to={to} className="text-soft hover:text-ink hover:underline">{name}</Link></li>)}
    </ul>
  </div>
);

export default function Layout() {
  const demo = useAppStore(isDemo);
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to the page</a>
      {demo && (
        <p role="status" className="bg-ink px-4 py-2 text-center text-haze">
          You are looking at sample items. Accounts, orders and bookings are switched off because the database is not connected.
        </p>
      )}
      <Navbar />
      <ServiceHubHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <PageBoundary key={pathname}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </PageBoundary>
      </main>
      <footer className="mt-16 border-t-[1.5px] bg-paper">
        <div className="wrap grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl font-bold">Amazon Clone</p>
            <p className="mt-2 max-w-sm text-soft">A student demo project. It is not connected to Amazon, nothing here is really for sale, and no payment is ever taken.</p>
          </div>
          <FooterList title="Visit" links={SERVICES.map(({ name, path }) => [name, path])} />
          <FooterList title="You" links={[['Orders and bookings', '/orders'], ['Saved items', '/wishlist'], ['Your activity', '/consumer-hub'], ['Profile', '/profile']]} />
          <FooterList title="Work with us" links={[['Sell or take jobs', '/partner'], ['Seller desk', '/seller'], ['Captain desk', '/captain-dashboard']]} />
        </div>
      </footer>
      <ShopBotChat />
    </div>
  );
}
