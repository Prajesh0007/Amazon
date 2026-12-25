import useCartStore from '../store/useCartStore';
import { useApi } from './hooks';

/** The offer for this kind of booking, worked out the same way as on the server. */
export function useBookingOffer(serviceType, price) {
  const { data } = useApi('/offers');
  const code = useCartStore((state) => state.code);
  const offers = data?.filter((offer) => offer.serviceType === serviceType) || [];
  const chosen = offers.find((offer) => offer.code === code && price >= offer.minSpend);
  return { offers, code: chosen?.code, discount: chosen ? Math.min(Math.round((price * chosen.percent) / 100), chosen.maxOff) : 0 };
}
