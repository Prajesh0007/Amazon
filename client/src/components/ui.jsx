import { useEffect, useId, useRef, useState } from 'react';
import { Link } from './Link';
import { AlertTriangle, Ban, Check, Clock, LoaderCircle, Minus, Plus, Star, Truck, Undo2, X } from 'lucide-react';
import { inr } from '../lib/format';
import Scene from '../three/Scene';

const HOLD_MS = 900;

/**
 * Nothing happens until the button has been held down for a moment, so an order or a deletion is never an accident.
 * Letting go early cancels. Screen readers press buttons without holding, and that counts.
 */
function useHold(act) {
  const [state, setState] = useState(''); // 'holding', or 'short' after letting go too soon.
  const timer = useRef(null);
  const latest = useRef(act);
  useEffect(() => { latest.current = act; });
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = (button) => {
    if (timer.current) return;
    setState('holding');
    timer.current = setTimeout(() => {
      timer.current = null;
      setState('');
      navigator.vibrate?.(30);
      latest.current(button);
    }, HOLD_MS);
  };
  const stop = () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    setState('short');
  };
  const key = (event) => event.key === 'Enter' || event.key === ' ';
  return [state, {
    onPointerDown: (event) => event.button === 0 && start(event.currentTarget),
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onBlur: stop,
    onContextMenu: (event) => event.preventDefault(),
    onKeyDown: (event) => { if (key(event)) { event.preventDefault(); if (!event.repeat) start(event.currentTarget); } },
    onKeyUp: (event) => { if (key(event)) { event.preventDefault(); stop(); } },
    onClick: (event) => { event.preventDefault(); if (event.detail === 0 && !timer.current) latest.current(event.currentTarget); },
  }];
}

/** Hold to pay, to confirm or to delete. A submit button sends its form once it has been held. */
function HoldButton({ type, onClick, busy, disabled, className, children, ...rest }) {
  const [state, handlers] = useHold((button) => (type === 'submit' ? button.form.requestSubmit() : onClick()));
  const hint = useId();
  return (
    <button type="button" className={`${className} btn-hold`} {...rest} {...handlers} data-hold={state || undefined} disabled={Boolean(busy || disabled)} aria-busy={busy || undefined} aria-describedby={hint}>
      {busy && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
      <span>{children}<span id={hint} className="hold-hint">{state ? 'Keep holding' : 'Press and hold'}</span></span>
    </button>
  );
}

/** One button. With `to` it is a link that looks the same. With `hold` it has to be held down. */
export function Button({ to, variant = 'plain', small, hold, busy, disabled, className = '', children, ...rest }) {
  const classes = `btn btn-${variant} ${small ? 'btn-small' : ''} ${className}`;
  if (hold) return <HoldButton className={classes} busy={busy} disabled={disabled} {...rest}>{children}</HoldButton>;
  if (to) return <Link to={to} className={classes} {...rest}>{children}</Link>;
  return (
    <button type="button" className={classes} {...rest} disabled={Boolean(busy || disabled)} aria-busy={busy || undefined}>
      {busy && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A labelled field. Pass a child to use something other than a text input. */
export function Field({ label, hint, error, children, className = '', ...input }) {
  const id = useId();
  const describedBy = error || hint ? `${id}-note` : undefined;
  const control = { id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {children ? children(control) : <input className="input" {...control} {...input} />}
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1 text-base ${error ? 'font-semibold text-brick' : 'text-soft'}`}>{error || hint}</p>
      )}
    </div>
  );
}

export const Notice = ({ tone = 'info', children, className = '' }) => (
  <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-[10px] border bg-paper px-4 py-3 ${tone === 'error' ? 'border-brick' : 'border-line'} ${className}`}>
    {tone === 'error' ? <AlertTriangle size={20} className="mt-0.5 flex-none text-brick" aria-hidden="true" /> : <Clock size={20} className="mt-0.5 flex-none text-hue" aria-hidden="true" />}
    <div className="min-w-0">{children}</div>
  </div>
);

export const Skeleton = ({ className = '' }) => <div className={`animate-pulse rounded-[14px] bg-line/60 ${className}`} aria-hidden="true" />;

export const Loading = ({ label = 'Loading' }) => (
  <div role="status" className="grid min-h-60 place-items-center text-soft">
    <span className="flex items-center gap-2"><LoaderCircle className="animate-spin" size={22} aria-hidden="true" /> {label}</span>
  </div>
);

export const Empty = ({ title, children, action, picture }) => (
  <div className="block-card grid grid-cols-1 justify-items-start gap-3 p-6 sm:p-10">
    {picture}
    <h2 className="text-2xl">{title}</h2>
    {children && <p className="prose-width text-soft">{children}</p>}
    {action}
  </div>
);

/** The title of a page, next to something from the town that belongs to it. Phones skip the model. */
export function PageHead({ title, children, action, scene }) {
  const [wide] = useState(() => window.matchMedia('(min-width: 48rem)').matches);
  return (
    <header className={`stage mb-8 grid items-center overflow-hidden rounded-[22px] ${scene && wide ? 'grid-cols-[1fr_minmax(16rem,24rem)]' : ''}`}>
      <div className="min-w-0 px-5 py-8 sm:px-10 sm:py-11">
        <h1 className="wrap-anywhere text-[2.6rem] leading-[1.05] sm:text-6xl">{title}</h1>
        {children && <p className="prose-width mt-3 wrap-anywhere text-lg">{children}</p>}
        {action && <div className="mt-6">{action}</div>}
      </div>
      {scene && wide && <Scene {...scene} className="h-60 lg:h-64" />}
    </header>
  );
}

/** The price now and, during a deal, the price before it. */
export const Price = ({ product, extra = 0 }) => (
  <>
    {inr(product.price + extra)}
    {product.was && <span className="ml-2 text-[0.72em] font-normal text-soft"><span className="sr-only">, was </span><s>{inr(product.was + extra)}</s></span>}
  </>
);

const STAR_WORDS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

export const StarPicker = ({ value, onChange }) => (
  <fieldset>
    <legend className="mb-1 font-semibold">Your rating</legend>
    <div className="flex items-center">
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="relative cursor-pointer rounded-[8px] p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-hue">
          <input type="radio" name="rating" value={star} checked={value === star} onChange={() => onChange(star)} className="sr-only" />
          <Star size={28} className={star <= value ? 'fill-taxi text-[#a98a45]' : 'text-soft'} aria-hidden="true" />
          <span className="sr-only">{star} of 5, {STAR_WORDS[star]}</span>
        </label>
      ))}
      <span className="ml-2 text-soft" aria-hidden="true">{STAR_WORDS[value]}</span>
    </div>
  </fieldset>
);

export function Stars({ rating, count, className = '' }) {
  if (!count) return <span className={`text-soft ${className}`}>No reviews yet</span>;
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Star size={16} className="fill-taxi text-[#a98a45]" aria-hidden="true" />
      <span className="font-semibold">{rating.toFixed(1)}</span>
      <span className="text-soft">({count})<span className="sr-only"> reviews, out of 5</span></span>
    </span>
  );
}

/** The green or brown square printed on food packs in India. */
export const VegMark = ({ veg }) => (
  <span className="inline-grid size-4 flex-none place-items-center rounded-[3px] border-2" style={{ borderColor: veg ? '#1c7a34' : '#9a3412', background: '#fff' }} role="img" aria-label={veg ? 'Vegetarian' : 'Not vegetarian'}>
    <span className="size-1.5 rounded-full" style={{ background: veg ? '#1c7a34' : '#9a3412' }} />
  </span>
);

export function Stepper({ value, max, onChange, label }) {
  return (
    <div className="inline-flex h-11 items-stretch overflow-hidden rounded-[12px] border border-hue bg-paper text-lg font-semibold shadow-[0_3px_0_color-mix(in_oklab,var(--hue)_72%,#0b1216)]">
      <button type="button" className="grid w-11 place-items-center text-hue hover:bg-hue hover:text-paper" onClick={() => onChange(value - 1)} aria-label={value === 1 ? `Remove ${label}` : `One less ${label}`}>
        <Minus size={18} aria-hidden="true" />
      </button>
      <output className="grid min-w-9 place-items-center tabular-nums" aria-label={`${value} of ${label}`}><span key={value} className="flip">{value}</span></output>
      <button type="button" className="grid w-11 place-items-center text-hue enabled:hover:bg-hue enabled:hover:text-paper disabled:opacity-40" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`One more ${label}`}>
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

const STATUS = {
  Placed: [Clock, 'text-hue'], Pending: [Clock, 'text-hue'], Packed: [Check, 'text-hue'], Confirmed: [Check, 'text-hue'],
  'Out for delivery': [Truck, 'text-hue'], Arriving: [Truck, 'text-hue'], 'In-Progress': [Truck, 'text-hue'],
  Delivered: [Check, 'text-leaf'], Completed: [Check, 'text-leaf'], Cancelled: [Ban, 'text-brick'], Missed: [Ban, 'text-brick'], Returned: [Undo2, 'text-soft'],
};
const STATUS_WORDS = { Missed: 'Nobody was free', Pending: 'Finding someone', 'In-Progress': 'In progress', Arriving: 'On the way' };

/** Icon and words together, so the state never depends on colour alone. */
export function Status({ value }) {
  const [Icon, color] = STATUS[value] || STATUS.Placed;
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <Icon size={18} strokeWidth={2.6} className={color} aria-hidden="true" /> {STATUS_WORDS[value] || value}
    </span>
  );
}

export const Total = ({ rows, total }) => (
  <dl className="grid gap-1.5">
    {rows.filter(Boolean).map(([name, value]) => (
      <div key={name} className="flex justify-between gap-4 text-soft">
        <dt>{name}</dt>
        <dd className="tabular-nums">{typeof value === 'number' ? inr(value) : value}</dd>
      </div>
    ))}
    <div className="mt-1 flex justify-between gap-4 border-t pt-2.5 text-xl font-semibold">
      <dt>Total</dt>
      <dd className="tabular-nums">{inr(total)}</dd>
    </div>
  </dl>
);

export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet block-card"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="p-5 sm:p-7">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} className="-m-2 grid size-11 place-items-center rounded-[10px] text-soft hover:text-ink" aria-label="Close">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center gap-4" aria-label="Pages">
      <Button small disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="tabular-nums text-soft">Page {page} of {pages}</span>
      <Button small disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}

export const Tabs = ({ tabs, value, onChange, label }) => (
  <div className="scroll-row mb-6" role="group" aria-label={label}>
    {tabs.map(([id, name, count]) => (
      <button key={id} type="button" className="chip" aria-pressed={value === id} onClick={() => onChange(id)}>
        {name}{count > 0 && <span className="tabular-nums opacity-80">{count}</span>}
      </button>
    ))}
  </div>
);

/** A photo that keeps its space while loading and does not show a broken icon if it fails. */
export const Photo = ({ src, alt = '', className = '', eager }) => (
  <img
    src={src}
    alt={alt}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    className={`bg-haze object-cover ${className}`}
    onError={(event) => {
      event.currentTarget.style.visibility = 'hidden';
    }}
  />
);
