import { useEffect, useState } from 'react';
import PartPrices from '../components/PartPrices';
import { useLocation, useParams } from 'react-router-dom';
import { Link } from '../components/Link';
import toast from 'react-hot-toast';
import api from '../api/apiClient';
import SignInGate from '../components/SignInGate';
import { Snowflake, Users } from 'lucide-react';
import AddToCart from '../components/AddToCart';
import AICompare from '../components/AICompare';
import { SaveButton } from '../components/ProductCard';
import QuestionSection from '../components/QuestionSection';
import RelatedProducts from '../components/RelatedProducts';
import ReviewList from '../components/ReviewList';
import StayForm from '../components/StayForm';
import TiltedCard from '../components/reactbits/TiltedCard';
import { Button, Empty, Field, Notice, Photo, Price, Skeleton, Stars, VegMark } from '../components/ui';
import ProductRow from '../components/ProductRow';
import { extraFor, stockOf } from '../lib/price';
import Swaps from '../components/Swaps';
import VisitForm from '../components/VisitForm';
import { clock, inr, photoAt } from '../lib/format';
import { useAction, useApi, useTitle } from '../lib/hooks';
import useAuthStore from '../store/useAuthStore';
import { photoName } from '../lib/photo';
import { serviceById } from '../lib/services';
import useProductStore from '../store/useProductStore';

function Gallery({ product, waiting }) {
  const [index, setIndex] = useState(0);
  const { images } = product;
  return (
    <div>
      {/* The photo from the card lands here and stays until the larger one has loaded. */}
      <div className="rounded-[14px] bg-cover bg-center" style={{ viewTransitionName: photoName(product._id), viewTransitionClass: 'photo', backgroundImage: index === 0 && waiting ? `url("${waiting}")` : undefined }}>
      <TiltedCard
        imageSrc={photoAt(images[index], 900)}
        altText={product.name}
        showTooltip={false}
        containerHeight="clamp(17rem, 46vw, 31rem)"
        imageHeight="100%"
        imageWidth="100%"
        rotateAmplitude={7}
        scaleOnHover={1.015}
        shadow={0}
        glare={0.2}
        radius={14}
        intro={false}
        gyroscope={false}
      />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2.5">
          {images.map((image, i) => (
            <button key={image} type="button" onClick={() => setIndex(i)} aria-label={`Photo ${i + 1} of ${images.length}`} aria-pressed={i === index} className={`overflow-hidden rounded-[10px] border-[3px] ${i === index ? 'border-hue' : 'border-transparent'}`}>
              <Photo src={photoAt(image, 160)} className="size-16 sm:size-20" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const SWATCHES = { White: '#f6f5f1', Black: '#22262a', Navy: '#26364f', Sand: '#d5c3a1', Olive: '#5e6440', Charcoal: '#41474c', Teal: '#2f7375', Plum: '#6b3f5d', Graphite: '#50565c' };

function Choices({ choices, picked, onPick }) {
  return choices.map(({ name, values, add }) => (
    <fieldset key={name}>
      <legend className="mb-1.5 font-semibold">{name}{picked[name] && <span className="font-normal text-soft"> {picked[name]}</span>}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value, i) => (
          <button key={value} type="button" className="chip" aria-pressed={picked[name] === value} onClick={() => onPick({ ...picked, [name]: value })}>
            {SWATCHES[value] && <span className="size-4 rounded-full border border-edge" style={{ background: SWATCHES[value] }} aria-hidden="true" />}{value}{add?.[i] > 0 && <span className="font-normal opacity-80">+{inr(add[i])}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  ));
}

function TellMe({ id }) {
  const ask = useAction(async () => {
    await api.post(`/products/${id}/waiting`);
    toast.success('We will tell you under the bell');
    return true;
  });
  return (
    <SignInGate action="hear when it is back">
      <Button variant="primary" busy={ask.busy} onClick={ask.run}>Tell me when it is back</Button>
      {ask.error && <Notice tone="error">{ask.error}</Notice>}
    </SignInGate>
  );
}

/** "Buy this again every 30 days." Shown on the health page when the day comes. */
function RefillPicker({ id }) {
  const { data, setData } = useApi('/refills');
  if (!data) return null;
  const now = data.find((refill) => refill.product._id === id)?.everyDays || 0;
  const save = async (everyDays) => {
    setData((old) => [...old.filter((refill) => refill.product._id !== id), ...(everyDays ? [{ product: { _id: id }, everyDays }] : [])]);
    try {
      await api.put(`/refills/${id}`, { everyDays });
      toast.success(everyDays ? `We will remind you every ${everyDays} days` : 'Reminder switched off');
    } catch {
      setData(data);
      toast.error('The reminder was not saved. Try again.');
    }
  };
  return (
    <Field label="Remind me to buy it again" className="w-full max-w-xs">
      {(control) => <select {...control} className="input" value={now} onChange={(event) => save(Number(event.target.value))}><option value={0}>No reminder</option>{[15, 30, 60, 90].map((days) => <option key={days} value={days}>Every {days} days</option>)}</select>}
    </Field>
  );
}

function Together({ id }) {
  const { data } = useApi(`/products/${id}/together`);
  return data?.length ? <ProductRow compact title="Often bought together" products={data} /> : null;
}

/** The same medicine for less, once a pharmacist has checked that it is the same. */
function Cheaper({ id }) {
  const { data } = useApi(`/products/${id}/cheaper`);
  if (!data?.length) return null;
  return (
    <Notice>
      <p className="font-semibold">Same ingredient and strength, for less</p>
      <ul className="mt-1 grid gap-1">{data.map((other) => <li key={other._id}><Link to={`/product/${other._id}`} className="link">{other.name}</Link>, {inr(other.price)}. Each tablet costs {other.saves}% less.</li>)}</ul>
      <p className="mt-1 text-soft">Checked by our pharmacist. Ask your doctor before you change a medicine you take regularly.</p>
    </Notice>
  );
}

function BuyBox({ product }) {
  const user = useAuthStore((state) => state.user);
  const [picked, setPicked] = useState({});
  if (product.serviceType === 'Stay') return <StayForm key={product._id} stay={product} />;
  if (product.serviceType === 'HomeService') return <div id="book" className="block-card scroll-mt-28 p-5"><VisitForm key={product._id} service={product} /></div>;
  if (product.serviceType === 'Ride') return <Button to="/ride-hub" variant="primary">See the fare for your trip</Button>;
  const { choices = [] } = product;
  const missing = choices.filter(({ name }) => !picked[name]).map(({ name }) => name.toLowerCase());
  const choice = choices.map(({ name }) => picked[name]).join(', ');
  // Until everything is chosen, the total says whether there is anything to choose from.
  const stock = missing.length ? product.stock : stockOf(product, choice);
  const gone = product.stock === 0;
  return (
    <div className="block-card grid justify-items-start gap-3 p-5">
      <p className={stock === 0 ? 'font-semibold text-brick' : stock < 10 ? 'font-semibold' : 'text-soft'}>{stock === 0 ? (gone ? 'Sold out for now' : `Sold out in ${choice}`) : stock < 10 ? `Only ${stock} left` : 'In stock'}</p>
      {product.timeToDeliver && stock > 0 && <p>Arrives in {product.timeToDeliver}</p>}
      {!gone && <Choices choices={choices} picked={picked} onPick={setPicked} />}
      {!missing.length && extraFor(product, choice) !== 0 && <p className="text-xl font-semibold tabular-nums"><Price product={product} extra={extraFor(product, choice)} /></p>}
      {product.needsPrescription && <Notice><p>This needs a prescription. <Link to="/health-hub" className="link">Add yours on the health page</Link> and you can order once it is approved.</p></Notice>}
      {gone ? <><TellMe id={product._id} />{product.serviceType === 'Grocery' && <Swaps product={product} />}</> : (
        <div className="flex flex-wrap items-center gap-3">
          {missing.length ? <Button variant="primary" disabled>Choose a {missing.join(' and a ')}</Button> : <AddToCart product={product} choice={choice} />}
          <Button to="/cart">Go to cart</Button>
        </div>
      )}
      {product.serviceType === 'Pharmacy' && user && <RefillPicker id={product._id} />}
    </div>
  );
}

export default function ProductDetails() {
  const { id } = useParams();
  const { data: answer, error, loading, reload } = useApi(`/products/${id}`);

  // What the card already knew is shown at once. The rest follows when the server answers.
  const { state } = useLocation();
  const loaded = answer?._id === id && !loading ? answer : null;
  const current = loaded || (state?.product?._id === id ? state.product : null);
  useTitle(current?.name || 'Item');
  useEffect(() => {
    if (loaded) useProductStore.getState().addViewed(loaded);
  }, [loaded]);

  if (error && !current) {
    return <div className="wrap py-10"><Empty title="We cannot show this item" action={<div className="flex flex-wrap gap-3"><Button variant="primary" to="/">Go to the town</Button><Button onClick={reload}>Try again</Button></div>}>{error}</Empty></div>;
  }
  if (!current) {
    return <div className="wrap grid gap-8 py-8 md:grid-cols-2" role="status" aria-label="Loading"><Skeleton className="h-96" /><div className="grid content-start gap-4"><Skeleton className="h-12" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div></div>;
  }

  const product = current;
  const service = serviceById(product.serviceType);
  const specs = Object.entries(product.specifications || {});
  const unit = { Stay: 'a night', HomeService: 'a visit', Ride: `to start, then ${inr(product.perKm)} a km` }[product.serviceType];
  const goods = !['Stay', 'Ride', 'HomeService'].includes(product.serviceType);

  return (
    <div data-hue={product.serviceType} className="tinted pb-1 pt-6">
      <div className="wrap">
        <nav aria-label="You are in" className="mb-4 flex gap-2 text-soft">
          <Link to={service.path} className="link">{service.name}</Link><span aria-hidden="true">/</span>
          <Link to={`${service.path}?category=${encodeURIComponent(product.category)}`} className="link">{product.category}</Link>
        </nav>
        <div className="grid items-start gap-8 md:grid-cols-[1.12fr_1fr] lg:gap-12">
          <Gallery key={product._id} product={product} waiting={state?.photo} />
          <div className="grid gap-4">
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-4xl sm:text-[2.8rem]">{product.name}</h1>
              <SaveButton product={product} className="flex-none" />
            </div>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {product.serviceType === 'Food' && <span className="inline-flex items-center gap-1.5"><VegMark veg={product.isVeg} /> {product.isVeg ? 'Vegetarian' : 'Not vegetarian'}</span>}
              {product.place && <span className="font-semibold">{product.place}</span>}
              {product.serviceType === 'Stay' && <span className="inline-flex items-center gap-1.5"><Users size={18} className="text-hue" aria-hidden="true" /> Sleeps {product.maxGuests}</span>}
              {product.hasAC && <span className="inline-flex items-center gap-1.5"><Snowflake size={18} className="text-hue" aria-hidden="true" /> Air conditioned</span>}
              <Stars rating={product.rating} count={product.numReviews} />
              {product.seller?.name && <span className="text-soft">From {product.seller.name}</span>}
            </p>
            <p className="font-semibold text-4xl tabular-nums"><Price product={product} /> {unit && <span className="font-sans text-lg font-normal text-soft">{unit}</span>}</p>
            <p className="prose-width text-lg">{product.description}</p>
            {product.amenities?.length > 0 && <ul className="flex flex-wrap gap-2">{product.amenities.map((name) => <li key={name} className="rounded-[8px] border bg-paper px-3 py-1">{name}</li>)}</ul>}
            {product.serviceType === 'Food' && <p>{product.allergens ? product.allergens.length ? <><strong>Contains {product.allergens.join(', ').toLowerCase()}.</strong> Tell the kitchen about a serious allergy, because dishes are cooked side by side.</> : 'None of the common allergens are in the recipe. Dishes are cooked side by side, so tell the kitchen about a serious allergy.' : 'The kitchen has not said what can set off an allergy. Ask before you order if you have one.'}</p>}
            {product.safety && <Notice><p className="font-semibold">Before you take it</p><ul className="my-1 list-disc pl-5">{product.safety.notes.map((note) => <li key={note}>{note}</li>)}</ul><p>Read the leaflet in the pack, and ask a pharmacist if you are unsure. <a className="link" href={product.safety.source} target="_blank" rel="noreferrer">More about this medicine</a></p></Notice>}
            {product.serviceType === 'Stay' && (product.rules || product.checkInHour !== undefined) && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{product.checkInHour !== undefined && <strong className="block">Check in from {clock(product.checkInHour)}</strong>}{product.rules}</p>}
            {product.kcal > 0 && <p>About {product.kcal} kcal and {product.protein || 0} g of protein in one serving.</p>}
            {product.guaranteeDays > 0 && <p><strong>Guaranteed for {product.guaranteeDays} days.</strong> If the problem comes back, the same person comes again for nothing.</p>}
            {loaded && product.salt && <Cheaper id={product._id} />}
            {product.serviceType === 'HomeService' && <PartPrices skill={product.category} />}
            {loaded ? <BuyBox product={product} /> : <Skeleton className="h-36" />}
            {specs.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 border-t pt-3">
                {specs.map(([name, value]) => <div key={name} className="contents"><dt className="py-1.5 text-soft">{name}</dt><dd className="py-1.5 font-semibold">{value}</dd></div>)}
              </dl>
            )}
          </div>
        </div>
      </div>
      {loaded && <div className="arrives wrap mt-20 grid gap-20">
        {goods && <AICompare key={product._id} product={product} />}
        <ReviewList key={`r${product._id}`} product={product} onChange={reload} />
        <QuestionSection key={`q${product._id}`} product={product} />
      </div>}
      {loaded && goods && <Together key={`t${product._id}`} id={product._id} />}
      <RelatedProducts product={product} />
    </div>
  );
}
