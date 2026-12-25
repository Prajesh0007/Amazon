import Rush from '../components/Rush';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import AddToCart from '../components/AddToCart';
import CartBar from '../components/CartBar';
import Choices from '../components/Choices';
import { Link } from '../components/Link';
import { BookTable } from '../components/Tables';
import { Button, Dialog, Empty, Field, Loading, Notice, Photo, Price, Stars, VegMark } from '../components/ui';
import { clock, inr, isOpen, photoAt } from '../lib/format';
import { useApi, useNow, useTitle } from '../lib/hooks';
import { extraFor } from '../lib/price';

/** Size, spice and extras, without leaving the menu. */
function Pick({ dish, onClose }) {
  const [picked, setPicked] = useState({});
  const missing = dish.choices.filter(({ name }) => !picked[name]).map(({ name }) => name.toLowerCase());
  const choice = dish.choices.map(({ name }) => picked[name]).join(', ');
  return (
    <Dialog title={dish.name} onClose={onClose}>
      <div className="grid justify-items-start gap-4">
        <Choices choices={dish.choices} picked={picked} onPick={setPicked} />
        <p className="text-2xl font-semibold tabular-nums"><Price product={dish} extra={missing.length ? 0 : extraFor(dish, choice)} /></p>
        {missing.length ? <Button variant="primary" disabled>Choose a {missing.join(' and a ')}</Button> : <AddToCart product={dish} choice={choice} />}
      </div>
    </Dialog>
  );
}

function Dish({ dish, onPick }) {
  const photo = photoAt(dish.images?.[0], 360);
  return (
    <li className="flex gap-4 border-b py-5 last:border-0">
      <div className="min-w-0 flex-1">
        <h3 className="flex items-start gap-2 text-xl leading-snug"><span className="mt-1.5"><VegMark veg={dish.isVeg} /></span><Link to={`/product/${dish._id}`} state={{ product: dish, photo }} className="wrap-anywhere hover:underline">{dish.name}</Link></h3>
        <p className="font-semibold text-lg tabular-nums"><Price product={dish} /></p>
        <Rush rush={dish.rush} />
        {dish.numReviews > 0 && <Stars rating={dish.rating} count={dish.numReviews} />}
        <p className="mt-1 line-clamp-3 text-soft wrap-anywhere">{dish.description}</p>
        {dish.allergens?.length > 0 && <p className="mt-1 text-soft">Contains {dish.allergens.join(', ').toLowerCase()}.</p>}
      </div>
      <div className="grid w-28 flex-none content-start justify-items-center gap-2 sm:w-36">
        <Photo src={photo} className="aspect-square w-full rounded-[14px]" />
        {dish.choices?.length && dish.stock !== 0 ? <Button variant="primary" small onClick={() => onPick(dish)} aria-label={`Choose options for ${dish.name}`}><Plus size={18} strokeWidth={2.6} aria-hidden="true" />Add</Button> : <AddToCart product={dish} small />}
      </div>
    </li>
  );
}

export default function Restaurant() {
  const { id } = useParams();
  const { data, error } = useApi(`/products/restaurants/${id}`);
  const now = useNow();
  const [params] = useSearchParams();
  const [find, setFind] = useState(params.get('find') || '');
  const [veg, setVeg] = useState(false);
  const [picking, setPicking] = useState(null);
  const [seating, setSeating] = useState(false);
  useTitle(data?.name || 'Restaurant');
  if (error && !data) return <div className="wrap py-10" data-hue="Food"><Empty title="We cannot show this restaurant" action={<Button variant="primary" to="/food-hub">See the food</Button>}>{error}</Empty></div>;
  if (!data) return <Loading />;
  const word = find.trim().toLowerCase();
  const dishes = data.dishes.filter((dish) => (!veg || dish.isVeg) && (!word || `${dish.name} ${dish.description} ${dish.category}`.toLowerCase().includes(word)));
  const kinds = [...new Set(dishes.map((dish) => dish.category))];
  const open = !data.closed && isOpen(data, now);
  const cover = data.photo || data.dishes[0]?.images?.[0];
  return (
    <div data-hue="Food" className="tinted pb-1">
      <div className="wrap max-w-4xl pt-6">
        <nav aria-label="You are in" className="mb-4"><Link to="/food-hub" className="link">Food</Link></nav>
        <header className="block-card overflow-hidden">
          {cover && <Photo src={photoAt(cover, 1100)} eager className="h-48 w-full sm:h-64" />}
          <div className="grid gap-1.5 p-5 sm:p-7">
            <h1 className="text-4xl wrap-anywhere sm:text-5xl">{data.name}</h1>
            <p className="text-soft">{data.tags?.join(', ')}</p>
            {data.description && <p className="prose-width text-lg wrap-anywhere">{data.description}</p>}
            <p className="flex flex-wrap gap-x-4"><Stars rating={data.rating} count={data.numReviews} /><span>About {data.avgDeliveryTime}, {inr(data.avgCostForTwo)} for two</span></p>
            {data.location?.address && <p className="text-soft wrap-anywhere">{data.location.address}</p>}
            {data.hours && <p className={`font-semibold ${open ? 'text-leaf' : 'text-brick'}`}>{data.closed ? 'Not taking orders right now' : open ? `Open until ${clock(data.hours.closes)}` : `Closed now. Cooks from ${clock(data.hours.opens)} to ${clock(data.hours.closes)}`}</p>}
            {data.seats > 0 && !data.closed && <Button className="mt-2 justify-self-start" onClick={() => setSeating(true)}>Eat there, book a table</Button>}
          </div>
        </header>
        {!data.closed && !open && <Notice className="mt-5">You can order now and choose a delivery time when the kitchen is open.</Notice>}
        <section className="mt-8" aria-labelledby="menu">
          <h2 id="menu" className="mb-3 text-3xl">Menu</h2>
          <div className="flex flex-wrap items-end gap-3"><Field className="min-w-0 flex-1 basis-60" label="Search this menu" type="search" maxLength={60} value={find} onChange={(event) => setFind(event.target.value)} /><button type="button" className="chip mb-1" aria-pressed={veg} onClick={() => setVeg(!veg)}>Vegetarian only</button></div>
          {kinds.length > 1 && <nav className="scroll-row mt-4" aria-label="Parts of the menu">{kinds.map((kind) => <a key={kind} href={`#${kind}`} className="chip" onClick={(event) => { event.preventDefault(); document.getElementById(kind).scrollIntoView({ behavior: 'smooth' }); }}>{kind}</a>)}</nav>}
          {dishes.length === 0 && <p className="mt-6 text-soft">{data.dishes.length ? 'No dish matches that.' : 'The menu is being written. Come back soon.'}</p>}
          {kinds.map((kind) => <section key={kind} id={kind} className="block-card mt-5 scroll-mt-36 px-5"><h3 className="border-b py-4 font-display text-2xl">{kind}</h3><ul>{dishes.filter((dish) => dish.category === kind).map((dish) => <Dish key={dish._id} dish={dish} onPick={setPicking} />)}</ul></section>)}
        </section>
      </div>
      <CartBar />
      {picking && <Pick dish={picking} onClose={() => setPicking(null)} />}
      {seating && <BookTable kitchen={data} onClose={() => setSeating(false)} onDone={() => {}} />}
    </div>
  );
}
