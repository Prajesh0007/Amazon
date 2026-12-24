import toast from 'react-hot-toast';
import { Link } from '../components/Link';
import AddToCart from '../components/AddToCart';
import { DeliveryMeter } from '../components/CartBar';
import { Button, Empty, PageHead, Photo } from '../components/ui';
import { inr, photoAt } from '../lib/format';
import { useTitle } from '../lib/hooks';
import { SERVICES } from '../lib/services';
import useAppStore, { isDemo } from '../store/useAppStore';
import { SaveAsList } from '../components/Lists';
import { linePrice, stockOf } from '../lib/price';
import Swaps from '../components/Swaps';
import { partsOf } from '../lib/services';
import useCartStore from '../store/useCartStore';
import useProductStore from '../store/useProductStore';
import Scene from '../three/Scene';

/** Out of the cart, but not forgotten. */
const keepForLater = (product, choice) => {
  const { saved, toggleSaved } = useProductStore.getState();
  if (!saved.some((item) => item.product._id === product._id)) toggleSaved(product);
  useCartStore.getState().remove(product._id, choice);
  toast('Moved to your saved items');
};

export default function Cart() {
  useTitle('Cart');
  const items = useCartStore((state) => state.items);
  const demo = useAppStore(isDemo);

  if (!items.length) {
    return (
      <div className="wrap py-10">
        <Empty title="Your cart is empty" picture={<Scene scene="parcel" id="open" className="h-52 w-72 max-w-full" />} action={<div className="flex flex-wrap gap-3"><Button variant="primary" to="/shopping-hub">Go shopping</Button><Button to="/food-hub">Order food</Button></div>}>
          Add something from the shops, the kitchen, the market or the pharmacy. Food, groceries and parcels are each checked out on their own.
        </Empty>
      </div>
    );
  }

  const groups = SERVICES.map((service) => ({ ...service, lines: items.filter((item) => item.product.serviceType === service.id) })).filter(({ lines }) => lines.length);
  return (
    <div className="wrap py-8">
      <PageHead title="Your cart" scene={{ scene: 'parcel', id: 'open' }}>Food, groceries and parcels each come when they are ready.</PageHead>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="arrives grid gap-6">
          {groups.map(({ id, name, lines }) => (
            <section key={id} data-hue={id} className="block-card px-4 sm:px-5">
              <h2 className="border-b py-3 text-xl">{name}</h2>
              <ul>
                {lines.map(({ product, qty, choice = '' }) => (
                  <li key={product._id + choice} className="grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-3 border-b py-4 last:border-0 sm:grid-cols-[4.5rem_1fr_auto_5.5rem] sm:items-center">
                    <Photo src={photoAt(product.images?.[0], 180)} className="size-18 rounded-[10px]" />
                    <div className="min-w-0">
                      <Link to={`/product/${product._id}`} className="font-semibold hover:underline">{product.name}</Link>
                      <p className="tabular-nums text-soft">{choice && `${choice}, `}{inr(linePrice({ product, choice }))} each</p>
                      <p className="flex flex-wrap gap-x-4"><button type="button" className="link" onClick={() => useCartStore.getState().remove(product._id, choice)}>Remove<span className="sr-only"> {product.name}</span></button><button type="button" className="link" onClick={() => keepForLater(product, choice)}>Save for later<span className="sr-only">, {product.name}</span></button></p>
                    </div>
                    <div className="col-start-2 sm:col-start-auto"><AddToCart product={product} choice={choice} small /></div>
                    <p className="col-start-2 font-semibold text-lg tabular-nums sm:col-start-auto sm:text-right">{inr(linePrice({ product, choice }) * qty)}</p>
                    {stockOf(product, choice) === 0 && <div className="col-span-full"><p className="mb-2 font-semibold text-brick">Sold out since you added it.</p>{id === 'Grocery' && <Swaps product={product} choice={choice} qty={qty} />}</div>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <aside className="block-card grid gap-4 p-5 lg:sticky lg:top-24">
          {partsOf(items).map((part, i) => {
            const sum = part.items.reduce((total, item) => total + item.qty * linePrice(item), 0);
            return (
              <section key={part.id} className={`grid gap-3 ${i ? 'border-t pt-4' : ''}`}>
                <p className="flex justify-between gap-3 font-display text-2xl"><span>{part.name}</span><span className="font-sans font-semibold tabular-nums">{inr(sum)}</span></p>
                <DeliveryMeter sum={sum} />
                {!demo && <Button variant="primary" to={`/checkout?part=${part.id}`}>Check out<span className="sr-only"> {part.name}</span></Button>}
              </section>
            );
          })}
          <p className="text-soft">Tax and delivery are added on the next page.</p>
          {demo && <p className="font-semibold">Orders are switched off in this preview.</p>}
          <SaveAsList />
        </aside>
      </div>
    </div>
  );
}
