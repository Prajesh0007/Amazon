import { inr } from '../lib/format';
import { useApi } from '../lib/hooks';
import { useGo } from './Link';
import useCartStore from '../store/useCartStore';
import { Button } from './ui';

/** Things to take instead of something that is sold out. In the cart, choosing one trades places with it. */
export default function Swaps({ product, choice, qty }) {
  const { data } = useApi(`/products/${product._id}/swaps`);
  const go = useGo();
  if (!data?.length) return null;
  const take = (other) => {
    if (qty && !other.choices?.length) {
      useCartStore.getState().remove(product._id, choice);
      useCartStore.getState().add(other, qty);
    } else go(`/product/${other._id}`);
  };
  return (
    <div className="grid gap-2">
      <p className="font-semibold">Take something like it instead</p>
      <div className="flex flex-wrap gap-2">{data.map((other) => <Button key={other._id} small onClick={() => take(other)}>{other.name}, {inr(other.price)}</Button>)}</div>
    </div>
  );
}
