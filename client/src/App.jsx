import { RouterProvider, createBrowserRouter, useLocation, Navigate } from 'react-router-dom';
import { ToastBar, Toaster } from 'react-hot-toast';
import { tr } from './i18n';
import Layout from './components/Layout';
import PageProblem from './components/PageProblem';
import { Button, Empty, Loading } from './components/ui';
import { turnBetween } from './lib/turn';
import useAuthStore from './store/useAuthStore';
import Home from './pages/Home';

const ROLE_NAMES = { admin: 'admins', seller: 'approved sellers', captain: 'approved captains', pharmacist: 'pharmacists' };

/**
 * Decides what to show, not what is allowed: the server checks the role again on every request.
 */
function Guard({ role, children }) {
  const { user, ready } = useAuthStore();
  const location = useLocation();
  if (!ready) return <Loading label="Checking your sign-in" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) {
    return (
      <div className="wrap py-10">
        <Empty title={`This page is for ${ROLE_NAMES[role]}`} action={role === 'admin' ? <Button to="/">Go to the town</Button> : <Button to="/partner" variant="primary">Apply to join</Button>}>
          You are signed in as {user.email}, which does not have access.
        </Empty>
      </div>
    );
  }
  return children;
}

/**
 * Each page is its own download, so opening the shop does not fetch the admin tools. The router
 * waits for it before it turns the page, so nobody turns to an empty one.
 */
const page = (path, load, props) => ({ path, lazy: async () => { const { default: Page } = await load(); return { Component: () => <Page {...props} /> }; } });
const guarded = (path, load, role) => ({ path, lazy: async () => { const { default: Page } = await load(); return { Component: () => <Guard role={role}><Page /></Guard> }; } });

const router = createBrowserRouter([{
  element: <Layout />,
  children: [{
    errorElement: <PageProblem />,
    hydrateFallbackElement: <Loading />,
    children: [
      { index: true, element: <Home /> },
      page('login', () => import('./pages/Auth')),
      page('register', () => import('./pages/Auth'), { register: true }),
      page('forgot', () => import('./pages/EmailLink'), { kind: 'forgot' }),
      page('reset', () => import('./pages/EmailLink'), { kind: 'reset' }),
      page('verify', () => import('./pages/EmailLink'), { kind: 'verify' }),
      page('trip/:code', () => import('./pages/Trip')),
      page('restaurant/:id', () => import('./pages/Restaurant')),
      page('product/:id', () => import('./pages/ProductDetails')),
      page('search', () => import('./pages/Search')),
      page('cart', () => import('./pages/Cart')),
      page('wishlist', () => import('./pages/Wishlist')),
      page('shopping-hub', () => import('./pages/ShoppingHub')),
      page('food-hub', () => import('./pages/FoodHub')),
      page('grocery-hub', () => import('./pages/GroceryHub')),
      page('health-hub', () => import('./pages/HealthHub')),
      page('stay-hub', () => import('./pages/StayHub')),
      page('ride-hub', () => import('./pages/RideHub')),
      page('genius-hub', () => import('./pages/GeniusHub')),
      guarded('checkout', () => import('./pages/Checkout')),
      guarded('orders', () => import('./pages/Orders')),
      guarded('orders/:id', () => import('./pages/OrderDetails')),
      guarded('consumer-hub', () => import('./pages/ConsumerHub')),
      guarded('profile', () => import('./pages/Profile')),
      guarded('group/:code', () => import('./pages/GroupOrder')),
      guarded('help', () => import('./pages/Help')),
      guarded('partner', () => import('./pages/Partner')),
      guarded('pharmacy-desk', () => import('./pages/PharmacyDesk'), 'pharmacist'),
      guarded('admin', () => import('./pages/Admin'), 'admin'),
      guarded('admin/:id', () => import('./pages/AdminService'), 'admin'),
      guarded('seller', () => import('./pages/SellerDashboard'), 'seller'),
      guarded('captain-dashboard', () => import('./pages/CaptainDashboard'), 'captain'),
      page('*', () => import('./pages/NotFound')),
    ],
  }],
}]);

// Set before the page turns, so motion.css knows which way.
router.subscribe((_, { viewTransitionOpts: turn }) => {
  if (turn) document.documentElement.dataset.turn = turnBetween(turn.currentLocation.pathname, turn.nextLocation.pathname);
});

export default function App() {
  return (
    <>
      <Toaster
        position="bottom-center"
        toastOptions={{
          duration: 3500,
          style: { background: 'var(--ink)', color: 'var(--haze)', borderRadius: 10, boxShadow: 'none', fontWeight: 600 },
        }}
      >
        {(message) => <ToastBar toast={{ ...message, message: tr(message.message) }} />}
      </Toaster>
      <RouterProvider router={router} />
    </>
  );
}
