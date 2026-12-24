import { Languages } from 'lucide-react';
import { LANGUAGES, lang, setLang } from '../i18n';

/** Each language is written in its own letters, so people find theirs whatever is showing. */
export default function LanguagePicker() {
  return (
    <label className="relative flex h-10 items-center gap-1 rounded-[10px] px-2 hover:bg-haze has-focus-visible:outline-3 has-focus-visible:outline-hue sm:h-11">
      <Languages size={21} aria-hidden="true" />
      <span className="hidden text-base font-semibold xl:inline" aria-hidden="true" translate="no">{LANGUAGES.find(([id]) => id === lang)[1]}</span>
      <select className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="Language" value={lang} onChange={(event) => setLang(event.target.value)}>
        {LANGUAGES.map(([id, name]) => <option key={id} value={id} lang={id}>{name}</option>)}
      </select>
    </label>
  );
}
