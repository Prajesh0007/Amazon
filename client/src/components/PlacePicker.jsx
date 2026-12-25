import { useState } from 'react';
import { useApi, useDebounced } from '../lib/hooks';
import { PLACES } from '../lib/places';
import { Field } from './ui';

/** Type any address. Saved places and well-known ones answer at once, and the map service knows the rest. */
export default function PlacePicker({ label, letter, value, onChange, exclude, active, onFocus, saved }) {
  const [typed, setTyped] = useState(null); // Null shows the chosen place.
  const [index, setIndex] = useState(-1);
  const words = (typed || '').trim().toLowerCase();
  const term = useDebounced(words, 350);
  const online = useApi(typed !== null && term.length > 2 ? '/bookings/places' : null, { q: term, ...(exclude && { lat: exclude.lat, lng: exclude.lng }) });
  const known = [...saved.map(({ name, address, lat, lng }) => ({ name, address, lat, lng })), ...PLACES].filter((place) => place.address !== exclude?.address && `${place.name || ''} ${place.address}`.toLowerCase().includes(words));
  const found = words.length > 2 && term === words && !online.error ? online.data || [] : [];
  const list = typed === null ? [] : [...known.slice(0, words ? 3 : 8), ...found.filter((place) => !known.some((other) => other.address === place.address))].slice(0, 9);
  const close = () => { setTyped(null); setIndex(-1); };
  const pick = (place) => { onChange(place); close(); };
  const onKeyDown = (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'Enter' && typed !== null) { event.preventDefault(); if (list.length) pick(list[Math.max(0, index)]); }
    if (!list.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
  };
  return (
    <Field label={`${letter}. ${label}`}>
      {(control) => (
        <div className="relative" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && close()}>
          <input {...control} className={`input ${active ? '!border-hue' : ''}`} role="combobox" aria-expanded={list.length > 0} aria-controls={`${control.id}-list`} aria-autocomplete="list" aria-activedescendant={index >= 0 ? `${control.id}-${index}` : undefined} autoComplete="off" maxLength={100} placeholder="Type any address or place" value={typed ?? value?.address ?? ''} onFocus={(event) => { onFocus(); setTyped(''); event.target.select(); }} onChange={(event) => { setTyped(event.target.value); setIndex(-1); }} onKeyDown={onKeyDown} />
          {typed !== null && (list.length > 0 || words.length > 2) && (
            <div className="block-card absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-auto p-1.5">
              <ul id={`${control.id}-list`} role="listbox" aria-label={label}>
                {list.map((place, i) => <li key={`${place.lat},${place.lng},${place.address}`} id={`${control.id}-${i}`} role="option" aria-selected={i === index}><button type="button" tabIndex={-1} onPointerDown={(event) => event.preventDefault()} onClick={() => pick(place)} className={`block w-full rounded-[8px] px-3 py-2 text-left hover:bg-haze ${i === index ? 'bg-haze' : ''}`}>{place.name && <strong className="block">{place.name}</strong>}{place.address}</button></li>)}
              </ul>
              {words.length > 2 && <p role="status" className="px-3 py-1.5 text-soft">{online.error || (term !== words || online.loading ? 'Searching the map' : list.length ? '' : 'No place with that name. Try fewer words, or press the map.')}</p>}
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
