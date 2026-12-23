import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGo } from './Link';
import { Search } from 'lucide-react';
import { inr, photoAt } from '../lib/format';
import { useApi, useDebounced } from '../lib/hooks';
import { serviceById } from '../lib/services';

const RECENT = 'searches';
const recentSearches = () => JSON.parse(localStorage.getItem(RECENT) || '[]');
const remember = (text) => localStorage.setItem(RECENT, JSON.stringify([text, ...recentSearches().filter((old) => old !== text)].slice(0, 5)));

/** Search box with live suggestions. Arrow keys move, Enter opens, Escape closes. */
export default function SearchSuggestions() {
  const [params] = useSearchParams();
  const current = params.get('q') || '';
  const [seen, setSeen] = useState(current);
  const [text, setText] = useState(current);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const navigate = useGo();
  if (seen !== current) {
    setSeen(current);
    setText(current);
  }

  const term = useDebounced(text.trim(), 220);
  const { data } = useApi(open && term.length > 1 ? '/products' : null, { keyword: term, limit: 6 });
  const list = open && term.length > 1 ? data?.products || [] : [];
  const showing = list.length > 0;
  const recent = open && !text.trim() ? recentSearches() : [];
  const search = (words) => {
    remember(words);
    go(`/search?q=${encodeURIComponent(words)}`);
  };

  const go = (path) => {
    setOpen(false);
    setIndex(-1);
    navigate(path);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') setOpen(false);
    if (!showing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    setIndex((i) => (i + step + list.length + 1) % (list.length + 1) === list.length ? -1 : (i + step + list.length + 1) % (list.length + 1));
  };

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        if (index >= 0 && list[index]) go(`/product/${list[index]._id}`);
        else if (text.trim()) search(text.trim());
      }}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <input
        className="input !pr-14"
        type="search"
        role="combobox"
        aria-label="Search every shop"
        aria-expanded={showing}
        aria-controls="search-options"
        aria-autocomplete="list"
        aria-activedescendant={index >= 0 ? `option-${index}` : undefined}
        placeholder="Try veg dinner under 300"
        maxLength={80}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <button type="submit" className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[8px] bg-taxi text-[#12263a]" aria-label="Search">
        <Search size={20} strokeWidth={2.5} aria-hidden="true" />
      </button>
      {recent.length > 0 && (
        <div className="block-card absolute inset-x-0 top-[calc(100%+6px)] z-40 p-1.5">
          <p className="px-2 pb-1 pt-1.5 text-base text-soft">You searched for</p>
          {recent.map((words) => <button key={words} type="button" onClick={() => search(words)} className="block w-full rounded-[8px] px-2 py-2 text-left font-semibold hover:bg-haze">{words}</button>)}
          <button type="button" onClick={() => { localStorage.removeItem(RECENT); setOpen(false); }} className="link px-2 py-2">Clear these</button>
        </div>
      )}
      {showing && (
        <ul id="search-options" role="listbox" aria-label="Suggestions" className="block-card absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden p-1.5">
          {list.map((product, i) => (
            <li key={product._id} id={`option-${i}`} role="option" aria-selected={i === index}>
              <button type="button" tabIndex={-1} onClick={() => go(`/product/${product._id}`)} onPointerEnter={() => setIndex(i)} className={`flex w-full items-center gap-3 rounded-[8px] p-2 text-left ${i === index ? 'bg-haze' : ''}`}>
                <img src={photoAt(product.images?.[0], 96)} alt="" className="size-11 flex-none rounded-[8px] object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{product.name}</span>
                  <span className="text-soft">{serviceById(product.serviceType)?.name}</span>
                </span>
                <span className="tabular-nums">{inr(product.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
