import { useApi } from '../lib/hooks';
import { photoAt, plural } from '../lib/format';
import useAuthStore from '../store/useAuthStore';
import AddToCart from './AddToCart';
import { Link } from './Link';
import { Photo } from './ui';

const daysTo = (date) => Math.ceil((Date.parse(date) - Date.now()) / 86_400_000);

function Due({ on }) {
  const days = daysTo(on);
  return <p className={days <= 0 ? 'font-semibold text-hue' : 'text-soft'}>{days <= 0 ? 'Time to buy it again' : `In ${plural(days, 'day')}`}</p>;
}

/** Health items this person asked to be reminded of, soonest first. */
export default function Refills() {
  const user = useAuthStore((state) => state.user);
  const { data } = useApi(user ? '/refills' : null);
  if (!user || !data?.length) return null;
  return (
    <section className="wrap mt-8" data-hue="Pharmacy">
      <h2 className="mb-3 text-3xl">Your refills</h2>
      <ul className="roll grid gap-3 md:grid-cols-2">
        {data.map(({ product, nextOn }) => (
          <li key={product._id} className="block-card flex items-center gap-4 p-3">
            <Photo src={photoAt(product.images?.[0], 160)} className="size-16 flex-none rounded-[10px]" />
            <div className="min-w-0 flex-1"><Link to={`/product/${product._id}`} className="font-semibold hover:underline">{product.name}</Link><Due on={nextOn} /></div>
            <AddToCart product={product} small />
          </li>
        ))}
      </ul>
    </section>
  );
}
