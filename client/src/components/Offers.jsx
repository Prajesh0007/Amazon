import { TicketPercent } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApi } from '../lib/hooks';
import { Link } from './Link';
import useCartStore from '../store/useCartStore';

/** Codes that work right now. Pressing one keeps it for checkout. */
export default function Offers({ serviceType, all = false }) {
  const { data } = useApi('/offers');
  const { code, setCode } = useCartStore();
  const offers = data?.filter((offer) => !serviceType || !offer.serviceType || offer.serviceType === serviceType);
  if (!offers?.length) return null;
  return (
    <section className="wrap mt-8" aria-label="Offers">
      <ul className="roll grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {offers.slice(0, all ? undefined : 3).map((offer) => (
          <li key={offer._id} data-hue={offer.serviceType} className="stage flex items-center gap-4 rounded-[14px] px-5 py-4">
            <TicketPercent size={28} strokeWidth={1.5} className="flex-none text-hue" aria-hidden="true" />
            <p className="min-w-0 flex-1"><strong className="tracking-wide">{offer.code}</strong><span className="block leading-snug">{offer.text}</span></p>
            <button type="button" className="chip" aria-pressed={code === offer.code} onClick={() => { setCode(code === offer.code ? '' : offer.code); toast(code === offer.code ? 'Offer put back' : `${offer.code} is ready to use`); }}>{code === offer.code ? 'Added' : 'Use'}<span className="sr-only"> {offer.code}</span></button>
          </li>
        ))}
      </ul>
      {!all && <Link to="/offers" className="link mt-3 inline-block">View all offers</Link>}
    </section>
  );
}
