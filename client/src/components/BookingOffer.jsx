import { inr } from '../lib/format';
import useCartStore from '../store/useCartStore';

export default function BookingOffer({ offers, price }) {
  const { code, setCode } = useCartStore();
  if (!offers.length) return null;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 font-semibold">Offers</legend>
      {offers.map((offer) => <label key={offer._id} className="flex items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--hue)]" disabled={price < offer.minSpend} checked={code === offer.code && price >= offer.minSpend} onChange={(event) => setCode(event.target.checked ? offer.code : '')} /><span><strong>{offer.code}</strong>, {offer.text}{price < offer.minSpend && <span className="text-soft"> (from {inr(offer.minSpend)})</span>}</span></label>)}
    </fieldset>
  );
}
