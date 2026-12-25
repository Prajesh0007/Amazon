import useAuthStore from '../store/useAuthStore';
import PharmacyDesk from './PharmacyDesk';
import SellerDashboard from './SellerDashboard';

/** The desk that fits whoever signed in. */
export default function BusinessDesk() {
  return useAuthStore((state) => state.user.role) === 'pharmacist' ? <PharmacyDesk /> : <SellerDashboard />;
}
