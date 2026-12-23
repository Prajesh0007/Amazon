import useCartStore, { MAX_QTY } from '../store/useCartStore';
import { Button, Stepper } from './ui';

/** The button turns into a counter once the item is in the cart, so the result is visible where you tapped. */
export default function AddToCart({ product, small, className = '' }) {
  const qty = useCartStore((state) => state.items.find((item) => item.product._id === product._id)?.qty || 0);
  const { setQty } = useCartStore.getState();
  if (qty > 0) return <Stepper value={qty} max={Math.min(MAX_QTY, product.stock ?? MAX_QTY)} onChange={(next) => setQty(product, next)} label={product.name} />;
  const soldOut = product.stock === 0;
  return (
    <Button variant="primary" small={small} disabled={soldOut} className={className} onClick={() => setQty(product, 1)} aria-label={soldOut ? undefined : `Add ${product.name} to cart`}>
      {soldOut ? 'Sold out' : small ? 'Add' : 'Add to cart'}
    </Button>
  );
}
