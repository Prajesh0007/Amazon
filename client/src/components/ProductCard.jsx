import { Link } from './Link';
import toast from 'react-hot-toast';
import { Heart } from 'lucide-react';
import { photoAt } from '../lib/format';
import { carryPhoto } from '../lib/photo';
import { isBooked } from '../lib/services';
import useProductStore from '../store/useProductStore';
import AddToCart from './AddToCart';
import Rush from './Rush';
import { Button, Photo, Price, Stars, VegMark } from './ui';

export function SaveButton({ product, className = '' }) {
  const saved = useProductStore((state) => state.saved.some((item) => item.product._id === product._id));
  const toggle = () => toast(useProductStore.getState().toggleSaved(product) ? 'Saved for later' : 'Removed from saved items');
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={`Save ${product.name}`} className={`grid size-11 place-items-center rounded-[12px] border bg-paper ${className}`}>
      <Heart size={20} className={saved ? 'fill-brick text-brick' : 'text-ink'} aria-hidden="true" />
    </button>
  );
}

const UNIT = { Stay: 'a night', HomeService: 'a visit' };

const detail = (product) => {
  if (product.serviceType === 'Stay') return [product.place, product.maxGuests && `sleeps ${product.maxGuests}`].filter(Boolean).join(', ');
  if (product.serviceType === 'HomeService') return product.timeToDeliver || product.category;
  if (product.stock === 0) return 'Sold out';
  if (product.needsPrescription) return 'Needs a prescription';
  if (product.stock < 10) return `Only ${product.stock} left`;
  return product.timeToDeliver ? `Arrives in ${product.timeToDeliver}` : product.category;
};

export default function ProductCard({ product, compact = false, place = 0 }) {
  const { _id, name, images, serviceType, isVeg, rating, numReviews } = product;
  const food = serviceType === 'Food';
  const photo = photoAt(images?.[0], compact ? 360 : 520);
  return (
    <article data-hue={serviceType} style={{ '--i': place }} className="block-card block-lift tilt deal relative flex h-full flex-col overflow-hidden">
      <Link to={`/product/${_id}`} state={{ product, photo }} onClick={(event) => carryPhoto(event, _id)} className="flex flex-1 flex-col focus-visible:outline-offset-[-3px]">
        <Photo src={photo} className={`w-full ${compact ? 'aspect-[5/3]' : 'aspect-[4/3]'}`} />
        <div className="flex flex-1 flex-col gap-1 px-3 pt-3 sm:px-4">
          <h3 className="flex items-start gap-2 text-lg leading-snug">
            {food && <span className="mt-1"><VegMark veg={isVeg} /></span>}
            {name}
          </h3>
          <p className={product.stock === 0 ? 'font-semibold text-brick' : 'text-soft'}>{detail(product)}</p>
          {numReviews > 0 && <Stars rating={rating} count={numReviews} />}
          <Rush rush={product.rush} />
        </div>
      </Link>
      {product.was && <span className="absolute left-2.5 top-2.5 rounded-[7px] bg-brick px-2 py-0.5 text-base font-semibold text-paper">Today only</span>}
      <SaveButton product={product} className="absolute right-2.5 top-2.5" />
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-3 pb-3 pt-2 sm:px-4">
        <p className="font-semibold text-xl tabular-nums">
          <Price product={product} />
          {UNIT[serviceType] && <span className="ml-1 font-sans text-base font-normal text-soft">{UNIT[serviceType]}</span>}
        </p>
        {isBooked(serviceType) ? (
          <Button small to={serviceType === 'Ride' ? '/ride-hub' : `/product/${_id}#book`} aria-label={`Book ${name}`}>{serviceType === 'Stay' ? 'See dates' : 'Book'}</Button>
        ) : (
          <AddToCart product={product} small />
        )}
      </div>
    </article>
  );
}
