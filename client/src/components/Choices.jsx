import { inr } from '../lib/format';

const SWATCHES = { White: '#f6f5f1', Black: '#22262a', Navy: '#26364f', Sand: '#d5c3a1', Olive: '#5e6440', Charcoal: '#41474c', Teal: '#2f7375', Plum: '#6b3f5d', Graphite: '#50565c' };

/** Size, colour, spice: one of each. */
export default function Choices({ choices, picked, onPick }) {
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
