import { clock, inr, isOpen, photoAt } from '../lib/format';
import { useNow } from '../lib/hooks';
import { Link } from './Link';
import { Photo, VegMark } from './ui';

/** A restaurant, and which of its dishes matched what was searched for. */
export default function RestaurantCard({ place, searched }) {
  const now = useNow();
  const open = !place.closed && isOpen(place, now);
  const cover = place.photo || place.dishes?.[0]?.images?.[0];
  return (
    <li data-hue="Food" className="block-card block-lift relative overflow-hidden">
      <div className="relative">
        <Photo src={photoAt(cover, 620)} className={`aspect-[16/10] w-full ${open ? '' : 'grayscale'}`} />
        <span className="absolute bottom-3 right-3 rounded-[8px] bg-paper px-2.5 py-0.5 font-semibold tabular-nums">{place.avgDeliveryTime}</span>
      </div>
      <div className="grid gap-1 px-4 pb-4 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-2xl leading-tight wrap-anywhere"><Link to={`/restaurant/${place._id}${searched ? `?find=${encodeURIComponent(searched)}` : ''}`} className="after:absolute after:inset-0">{place.name}</Link></h3>
          <span className={`flex-none rounded-[7px] px-2 py-0.5 font-semibold tabular-nums ${place.numReviews ? 'bg-leaf text-paper' : 'border text-soft'}`}>{place.numReviews ? <><span className="sr-only">Rated </span>{place.rating.toFixed(1)}<span aria-hidden="true"> ★</span></> : 'New'}</span>
        </div>
        <p className="flex justify-between gap-3 text-soft"><span>{place.tags?.join(', ')}</span><span className="flex-none">{inr(place.avgCostForTwo)} for two</span></p>
        {!open && <p className="font-semibold text-brick">{place.closed ? 'Not taking orders right now' : `Closed now. Cooks from ${clock(place.hours.opens)} to ${clock(place.hours.closes)}`}</p>}
        {searched && place.dishes?.length > 0 && (
          <ul className="mt-1.5 grid gap-1 border-t pt-2.5" aria-label="Dishes that match">
            {place.dishes.map((dish) => <li key={dish._id} className="flex items-center gap-2"><VegMark veg={dish.isVeg} /><span className="min-w-0 flex-1 truncate">{dish.name}</span><span className="tabular-nums">{inr(dish.price)}</span></li>)}
          </ul>
        )}
      </div>
    </li>
  );
}
