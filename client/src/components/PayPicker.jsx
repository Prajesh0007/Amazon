import { useState } from 'react';
import { Banknote, CreditCard, Landmark, ShieldCheck, Smartphone } from 'lucide-react';
import { cardProblems, digitsOf, networkOf } from '../lib/card';
import { Field } from './ui';

const WAYS = [
  ['upi', 'UPI', 'Scan a QR code, or open your UPI app', Smartphone],
  ['card', 'Card', 'Visa, Mastercard, RuPay and others', CreditCard],
  ['netbanking', 'Net banking', 'Sign in at your own bank', Landmark],
  ['cash', 'Cash on delivery', 'Hand it over at the door', Banknote],
];

/** Finds a typing mistake before the bank does. It stays in this browser. */
function CardCheck() {
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [left, setLeft] = useState({}); // Only fields that were left are marked, not the one being typed in.
  const problems = cardProblems(card);
  const network = networkOf(digitsOf(card.number));
  const bind = (name, tidy) => ({ value: card[name], inputMode: 'numeric', autoComplete: 'off', onChange: (event) => setCard({ ...card, [name]: tidy(event.target.value) }), onBlur: () => setLeft({ ...left, [name]: Boolean(card[name]) }), error: left[name] ? problems[name] : undefined });
  const good = card.number && !Object.keys(problems).length;
  return (
    <details className="mt-4 rounded-[14px] border p-4">
      <summary className="cursor-pointer font-semibold">Check my card first (optional)</summary>
      <p className="my-3 text-soft">This only looks for typing mistakes, in your browser. Nothing is sent or saved. You enter the card in the bank's window to pay.</p>
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem_6rem]">
        <Field label={network ? `${network.name} number` : 'Card number'} placeholder="4111 1111 1111 1111" maxLength={23} {...bind('number', (text) => digitsOf(text).slice(0, 19).replace(/(.{4})(?=.)/g, '$1 '))} />
        <Field label="Valid until" placeholder="08/29" maxLength={5} {...bind('expiry', (text) => { const digits = digitsOf(text).slice(0, 4); return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits; })} />
        <Field label="CVV" type="password" maxLength={4} {...bind('cvv', digitsOf)} />
      </div>
      {good && <p className="mt-3 flex items-center gap-2 font-semibold text-leaf" role="status"><ShieldCheck size={20} aria-hidden="true" />This card looks right.</p>}
    </details>
  );
}

export default function PayPicker({ value, onChange, online }) {
  return (
    <section className="block-card p-5 sm:p-6">
      <h2 className="mb-3 text-2xl">How do you want to pay?</h2>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {WAYS.map(([id, name, note, Icon]) => { const off = id !== 'cash' && !online; return (
          <label key={id} className={`flex items-center gap-3 rounded-[14px] border p-4 has-focus-visible:outline-3 has-focus-visible:outline-hue ${off ? 'opacity-55' : 'cursor-pointer'} ${value === id ? 'border-hue ring-1 ring-hue' : ''}`}>
            <input type="radio" name="pay" className="size-5 flex-none accent-[var(--hue)]" disabled={off} checked={value === id} onChange={() => onChange(id)} />
            <Icon size={26} strokeWidth={1.6} className="flex-none text-hue" aria-hidden="true" />
            <span><strong className="block">{name}</strong><span className="text-soft">{note}</span></span>
          </label>
        ); })}
      </div>
      {!online && <p className="mt-3 text-soft">Online payment is not switched on yet, so only cash works.</p>}
      {value === 'card' && <CardCheck />}
    </section>
  );
}
