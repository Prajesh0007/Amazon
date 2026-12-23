import { lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Layout from './components/Layout';
import { Button, Empty, Loading } from './components/ui';
import useAuthStore from './store/useAuthStore';
import Home from './pages/Home';

// Each page is its own download, so opening the shop does not fetch the admin tools.
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const Search = lazy(() => import('./pages/Search'));
const Cart = lazy(() => import('./pages/Cart'));
const Auth = lazy(() => import('./pages/Auth'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetails = lazy(() => import('./pages/OrderDetails'));
const Profile = lazy(() => import('./pages/Profile'));
const Partner = lazy(() => import('./pages/Partner'));
const Admin = lazy(() => import('./pages/Admin'));
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'));
const CaptainDashboard = lazy(() => import('./pages/CaptainDashboard'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const ConsumerHub = lazy(() => import('./pages/ConsumerHub'));
const ShoppingHub = lazy(() => import('./pages/ShoppingHub'));
const FoodHub = lazy(() => import('./pages/FoodHub'));
const GroceryHub = lazy(() => import('./pages/GroceryHub'));
const HealthHub = lazy(() => import('./pages/HealthHub'));
const StayHub = lazy(() => import('./pages/StayHub'));
const RideHub = lazy(() => import('./pages/RideHub'));
const GeniusHub = lazy(() => import('./pages/GeniusHub'));
const NotFound = lazy(() => import('./pages/NotFound'));

const ROLE_NAMES = { admin: 'admins', seller: 'approved sellers', captain: 'approved captains' };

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

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Toaster
        position="bottom-center"
        toastOptions={{
          duration: 3500,
          style: { background: 'var(--paper)', color: 'var(--ink)', border: '1.5px solid var(--line)', borderBottomWidth: 5, borderRadius: 12, boxShadow: 'none', fontWeight: 600 },
        }}
      />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="login" element={<Auth key="in" />} />
          <Route path="register" element={<Auth key="up" register />} />
          <Route path="product/:id" element={<ProductDetails />} />
          <Route path="search" element={<Search />} />
          <Route path="cart" element={<Cart />} />
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="shopping-hub" element={<ShoppingHub />} />
          <Route path="food-hub" element={<FoodHub />} />
          <Route path="grocery-hub" element={<GroceryHub />} />
          <Route path="health-hub" element={<HealthHub />} />
          <Route path="stay-hub" element={<StayHub />} />
          <Route path="ride-hub" element={<RideHub />} />
          <Route path="genius-hub" element={<GeniusHub />} />
          <Route path="checkout" element={<Guard><Checkout /></Guard>} />
          <Route path="orders" element={<Guard><Orders /></Guard>} />
          <Route path="orders/:id" element={<Guard><OrderDetails /></Guard>} />
          <Route path="consumer-hub" element={<Guard><ConsumerHub /></Guard>} />
          <Route path="profile" element={<Guard><Profile /></Guard>} />
          <Route path="partner" element={<Guard><Partner /></Guard>} />
          <Route path="admin" element={<Guard role="admin"><Admin /></Guard>} />
          <Route path="seller" element={<Guard role="seller"><SellerDashboard /></Guard>} />
          <Route path="captain-dashboard" element={<Guard role="captain"><CaptainDashboard /></Guard>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
