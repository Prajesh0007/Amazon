import useCartStore, { MAX_QTY } from '../store/useCartStore';
import { stockOf, usualChoice } from '../lib/price';
import { Plus } from 'lucide-react';
import { Button, Stepper } from './ui';

/** The button turns into a counter once the item is in the cart, so the result is visible where you tapped. */
export default function AddToCart({ product, choice: picked, small, className = '' }) {
  const choice = picked ?? (usualChoice(product) || undefined);
  const qty = useCartStore((state) => state.items.find((item) => item.product._id === product._id && (item.choice || '') === (choice || ''))?.qty || 0);
  const { setQty } = useCartStore.getState();
  const left = choice === undefined ? product.stock : stockOf(product, choice);
  // On a card there is no room to pick a size, so the button leads to the page that has it.
  if (product.choices?.length && choice === undefined && product.stock !== 0) return <Button small={small} to={`/product/${product._id}`} aria-label={`Choose options for ${product.name}`}>Choose</Button>;
  if (qty > 0) return <Stepper value={qty} max={Math.min(MAX_QTY, left ?? MAX_QTY)} onChange={(next) => setQty(product, next, choice)} label={product.name} />;
  const soldOut = left === 0;
  return (
    <Button variant="primary" small={small} disabled={soldOut} className={className} onClick={() => setQty(product, 1, choice)} aria-label={soldOut ? undefined : `Add ${product.name} to cart`}>
      {small && !soldOut && <Plus size={18} strokeWidth={2.6} aria-hidden="true" />}{soldOut ? 'Sold out' : small ? 'Add' : 'Add to cart'}
    </Button>
  );
}
