import { SKILLS } from '../lib/skills';

export default function SkillPicker({ label, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">{SKILLS.map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={value.includes(id)} onClick={() => onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id])}>{name}</button>)}</div>
    </fieldset>
  );
}
