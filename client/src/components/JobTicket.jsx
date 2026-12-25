import { inr } from '../lib/format';
import { serviceById } from '../lib/services';
import { Button } from './ui';

/** Leans towards the pointer, like a card held in the hand. */
const lean = ({ currentTarget: card, pointerType, clientX, clientY }) => {
  if (pointerType !== 'mouse') return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--ry', `${((clientX - box.left) / box.width - 0.5) * 11}deg`);
  card.style.setProperty('--rx', `${((clientY - box.top) / box.height - 0.5) * -9}deg`);
};
const rest = ({ currentTarget: card }) => ['--rx', '--ry'].forEach((turn) => card.style.removeProperty(turn));

/** One live job: where from, where to, and what it pays. Holding the button takes it. */
export default function JobTicket({ service, title, from, to, facts = [], pay, note, busy, disabled, onAccept }) {
  const { icon: Icon, name } = serviceById(service);
  return (
    <li data-hue={service} className="ticket" onPointerMove={lean} onPointerLeave={rest}>
      <div className="ticket-stub">
        <Icon size={30} strokeWidth={1.6} aria-hidden="true" />
        <p><span className="block text-3xl font-semibold leading-none tabular-nums">{inr(pay)}</span>for you</p>
      </div>
      <div className="ticket-body">
        <h3 className="font-display text-2xl leading-tight wrap-anywhere">{title || name}</h3>
        {note && <p className="font-semibold text-hue">{note}</p>}
        <ol className="way">
          <li><span className="sr-only">From </span>{from}</li>
          {to && <li><span className="sr-only">To </span>{to}</li>}
        </ol>
        {facts.filter(Boolean).length > 0 && <p className="text-soft">{facts.filter(Boolean).join(', ')}</p>}
        <Button hold variant="primary" className="w-full" busy={busy} disabled={disabled} onClick={onAccept}>Accept<span className="sr-only"> {title || name}</span></Button>
      </div>
    </li>
  );
}
