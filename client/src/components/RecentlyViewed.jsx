import useProductStore from '../store/useProductStore';
import ProductRow from './ProductRow';
import { Button } from './ui';

export default function RecentlyViewed({ except }) {
  const viewed = useProductStore((state) => state.viewed);
  const items = viewed.filter((product) => product._id !== except);
  if (items.length < 2) return null;
  return (
    <>
      <ProductRow compact title="You looked at these" products={items} />
      <div className="wrap"><Button small onClick={() => useProductStore.getState().clearViewed()}>Clear this list</Button></div>
    </>
  );
}
