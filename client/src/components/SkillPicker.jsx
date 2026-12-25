import { SKILLS, isTrade } from '../lib/skills';

/** `trade` shows only one kind of work. Without it, the kind follows from what is already chosen. */
export default function SkillPicker({ label, value, onChange, trade = value.length ? isTrade(value[0]) : undefined }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">{SKILLS.filter(([id]) => trade === undefined || isTrade(id) === trade).map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={value.includes(id)} onClick={() => onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id])}>{name}</button>)}</div>
    </fieldset>
  );
}
