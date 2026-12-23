import { inr, plural } from '../lib/format';
import useCartStore, { countItems, sumItems } from '../store/useCartStore';
import { Button } from './ui';

export const FREE_DELIVERY_FROM = 1000;

/** How far the cart is from free delivery. */
export function DeliveryMeter({ sum }) {
  const left = FREE_DELIVERY_FROM - sum;
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1.5 text-base font-semibold leading-tight">{left > 0 ? `Add ${inr(left)} more for free delivery` : 'Delivery is free on this order'}</p>
      <div className="h-2.5 overflow-hidden rounded-[4px] bg-line" role="progressbar" aria-label="Progress to free delivery" aria-valuemin={0} aria-valuemax={FREE_DELIVERY_FROM} aria-valuenow={Math.min(sum, FREE_DELIVERY_FROM)}>
        <div className="h-full rounded-[4px] bg-leaf transition-[width] duration-300" style={{ width: `${Math.min(100, (sum / FREE_DELIVERY_FROM) * 100)}%` }} />
      </div>
    </div>
  );
}

/** Stays at the bottom of the food and grocery pages while there is something in the cart. */
export default function CartBar() {
  const count = useCartStore(countItems);
  const sum = useCartStore(sumItems);
  if (!count) return null;
  return (
    <div className="pointer-events-none sticky bottom-3 z-20 mt-6 pl-3 pr-20 sm:px-4 sm:pr-48">
      <div className="block-card pointer-events-auto mx-auto flex max-w-3xl items-center gap-x-4 px-4 py-3 sm:gap-x-6">
        <DeliveryMeter sum={sum} />
        <Button to="/cart" variant="primary" small className="flex-none">{plural(count, 'item')}, {inr(sum)}</Button>
      </div>
    </div>
  );
}
