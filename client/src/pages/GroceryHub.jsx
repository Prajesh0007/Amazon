import { useState } from 'react';
import toast from 'react-hot-toast';
import { Truck } from 'lucide-react';
import BuyAgain from '../components/BuyAgain';
import CartBar from '../components/CartBar';
import Catalogue from '../components/Catalogue';
import HubHero, { Sheet } from '../components/HubHero';
import Deals from '../components/Deals';
import { SavedLists } from '../components/Lists';
import WeeklyOrders from '../components/WeeklyOrders';
import Offers from '../components/Offers';
import { Button, Photo } from '../components/ui';
import { inr, photoAt, slotText } from '../lib/format';
import { useApi, useTitle } from '../lib/hooks';
import useCartStore from '../store/useCartStore';

const BASKETS = [
  ['Breakfast', ['Whole milk', 'Free-range eggs', 'Country sourdough', 'Robusta bananas']],
  ['Sabzi for the week', ['Potatoes', 'Red onions', 'Vine tomatoes', 'Baby spinach', 'Carrots']],
  ['Movie night', ['Assorted chips', 'Choc-chip cookies', 'Lemon iced tea']],
];

/** Ready-made lists: several everyday items added with one tap, at their normal prices. */
function Baskets() {
  const { data } = useApi('/products', { serviceType: 'Grocery', limit: 48 });
  const [added, setAdded] = useState([]);
  if (!data) return null;
  const baskets = BASKETS.map(([name, starts]) => ({ name, items: starts.map((start) => data.products.find((p) => p.name.startsWith(start) && p.stock > 0)).filter(Boolean) })).filter(({ items }) => items.length > 1);
  if (!baskets.length) return null;
  return (
    <section className="wrap mt-8">
      <h2 className="mb-3 text-2xl">Add a whole list</h2>
      <div className="roll grid gap-4 md:grid-cols-3">
        {baskets.map(({ name, items }) => (
          <div key={name} className="block-card p-4">
            <div className="mb-3 flex -space-x-3">
              {items.map((item) => <Photo key={item._id} src={photoAt(item.images[0], 120)} className="size-13 rounded-[10px] border-2 border-paper" />)}
            </div>
            <h3 className="text-xl">{name}</h3>
            <p className="mb-3 text-soft">{items.map((item) => item.name.split(',')[0]).join(', ')}</p>
            <Button
              small
              onClick={() => {
                items.forEach((item) => useCartStore.getState().add(item));
                setAdded((list) => [...list, name]);
                toast.success(`${items.length} items added to your cart`);
              }}
            >
              {added.includes(name) ? 'Add again' : 'Add all'} for {inr(items.reduce((sum, item) => sum + item.price, 0))}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function GroceryHub() {
  useTitle('Grocery');
  const slots = useApi('/orders/slots');
  const free = slots.data?.find(({ left }) => left > 0);
  return (
    <div data-hue="Grocery">
      <HubHero id="Grocery" title="The market is open" text="Fruit, vegetables, dairy and staples. Fill the basket to ₹1,000 and delivery is free.">
        {free && <p className="inline-flex items-center gap-2.5 font-semibold"><Truck size={21} strokeWidth={1.75} className="text-hue" aria-hidden="true" /> Next free delivery: {slotText(free.start)}</p>}
      </HubHero>
      <Sheet>
        <Offers serviceType="Grocery" />
        <WeeklyOrders />
        <SavedLists />
        <Baskets />
        <Deals serviceType="Grocery" />
        <Catalogue serviceType="Grocery" search="Search the market" compact />
        <BuyAgain serviceType="Grocery" />
        <CartBar />
      </Sheet>
    </div>
  );
}
