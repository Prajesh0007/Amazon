/**
 * Languages. Pages are written in English, and every piece of text passes through here on its way to the screen
 * (see jsx-runtime.js). words.txt holds one sentence a line: English | Hindi | Marathi | Tamil.
 * {0} stands for anything and {#} for a number. A sentence that is not in the list stays in English.
 */
export const LANGUAGES = [['en', 'English'], ['hi', 'हिन्दी'], ['mr', 'मराठी'], ['ta', 'தமிழ்']];
const saved = globalThis.localStorage?.getItem('lang');
export const lang = LANGUAGES.some(([id]) => id === saved) ? saved : 'en';
/** For dates. Digits stay 0 to 9, as they are on prices. */
export const locale = `${lang}-IN-u-nu-latn`;

export const setLang = (next) => {
  localStorage.setItem('lang', next);
  window.location.reload();
};

let exact = null;
let patterns = [];
let known = new Map();

export function read(text, column) {
  exact = new Map();
  patterns = [];
  known = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const cells = line.split(' | ');
    const [from, to] = [cells[0], cells[column]];
    if (!/\{[\d#]\}/.test(from)) exact.set(from, to);
    else {
      const names = [];
      const source = from.split(/(\{[\d#]\})/).map((part) => {
        if (!/^\{[\d#]\}$/.test(part)) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        names.push(part);
        return part === '{#}' ? '([\\d,.]+)' : '(.+?)';
      }).join('');
      patterns.push({ test: new RegExp(`^${source}$`, 's'), names, to, weight: from.replace(/\{[\d#]\}/g, '').length });
    }
  }
  patterns.sort((a, b) => b.weight - a.weight); // The most exact sentence wins.
}

export async function loadWords() {
  document.documentElement.lang = lang;
  if (lang === 'en') return;
  const [{ default: text }] = await Promise.all([import('./words.txt?raw'), lang === 'ta' && import('./tamil.js')]);
  read(text, LANGUAGES.findIndex(([id]) => id === lang));
}

const one = (text) => exact.get(text) || exact.get(text[0].toUpperCase() + text.slice(1));
/** "gluten, milk" is translated word by word, if every word is known. */
const listed = (text) => {
  const parts = text.split(', ').map(one);
  return parts.length > 1 && parts.every(Boolean) ? parts.join(', ') : undefined;
};
// "{0} to {1}" also fits half the sentences in the world. With so little to go by, only short values count.
const fits = (weight, values) => weight > 8 || values.every((value) => value.length <= (values.length > 1 ? 32 : 60) && !/\.( |$)/.test(value));

/** The translation and how much of the sentence was recognised, or nothing. */
const find = (text, depth = 0) => {
  if (!text) return undefined;
  const known = one(text) || listed(text);
  if (known) return { line: known, weight: 1000 };
  for (const { test, names, to, weight } of patterns) {
    const [, ...values] = test.exec(text) || [];
    if (values.length && fits(weight, values)) return { line: names.reduce((line, name, i) => line.replace(name, () => (depth < 3 && find(values[i], depth + 1)?.line) || values[i]), to), weight };
  }
  return undefined;
};

// Characters no language uses. They hold the place of a link or an icon inside a sentence.
const HELD = '\uE000-\uE0FF';
const EDGES = new RegExp(`^([\\s${HELD}]*)(.*?)([\\s${HELD}]*)$`, 's');
const search = (text) => {
  if (known.has(text)) return known.get(text);
  const [, before, middle, after] = EDGES.exec(text);
  const inner = middle.replace(/\s+/g, ' ');
  const whole = find(text.replace(/\s+/g, ' ').trim());
  const part = find(inner);
  const result = whole && !(part?.weight > whole.weight) ? /^\s*/.exec(text)[0] + whole.line + /\s*$/.exec(text)[0] : part && before + part.line + after;
  if (known.size > 4000) known.clear();
  known.set(text, result);
  return result;
};

export const tr = (text) => (exact && typeof text === 'string' && /[A-Za-z]{2}/.test(text) && search(text)) || text;

const plain = (child) => typeof child === 'string' || typeof child === 'number';
/** Translates what is inside an element. A sentence with links or values in it is translated as one. */
export function trChildren(children) {
  if (!exact) return children;
  if (typeof children === 'string') return tr(children);
  if (!Array.isArray(children) || !children.some((child) => typeof child === 'string' && /[A-Za-z]{2}/.test(child))) return children;
  if (!children.some((child) => Array.isArray(child) || typeof child === 'function')) {
    const held = [];
    const text = children.map((child) => {
      if (plain(child)) return child;
      if (child === null || child === undefined || typeof child === 'boolean') return '';
      held.push(child);
      return String.fromCharCode(0xe000 + held.length - 1);
    }).join('');
    const line = search(text);
    if (line) return line.split(new RegExp(`([${HELD}])`)).map((part) => (/^[\uE000-\uE0FF]$/.test(part) ? held[part.charCodeAt(0) - 0xe000] : part));
  }
  return children.map(tr);
}
