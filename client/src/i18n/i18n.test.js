// node --test src/i18n/i18n.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { read, tr, trChildren } from './index.js';

const text = readFileSync(new URL('./words.txt', import.meta.url), 'utf8');
const marks = (line) => (line.match(/\{[\d#]\}/g) || []).sort().join();

test('every line has all four languages, each once, with the same marks', () => {
  const seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const cells = line.split(' | ');
    assert.equal(cells.length, 4, line);
    assert.ok(cells.every((cell) => cell.trim()), line);
    assert.ok(!seen.has(cells[0]), `twice: ${cells[0]}`);
    seen.add(cells[0]);
    cells.slice(1).forEach((cell) => assert.ok(marks(cell) === marks(cells[0]) || marks(cells[0]) === '{0}' && /not \{0\} yet|set the \{0\}/.test(cells[0]), line));
  }
});

test('sentences keep their values and links, in the order of the language', () => {
  const link = { type: 'a' };
  assert.equal(tr('Add to cart'), 'Add to cart', 'English is left alone');
  read(text, 1);
  assert.equal(tr('Add to cart'), 'कार्ट में डालें');
  assert.equal(tr('Red apples, 1 kg'), 'Red apples, 1 kg', 'names of things stay');
  assert.equal(trChildren(['Page ', 2, ' of ', 9]).join(''), 'पन्ना 2, कुल 9');
  assert.deepEqual(trChildren(['May they add ', '₹400', ' for ', link, '?']), ['क्या वे ', link, ' के ₹400 जोड़ सकते हैं?']);
  assert.deepEqual(trChildren([link, ' Add photos']), ['', link, ' फ़ोटो जोड़ें'], 'an icon keeps its place');
  assert.equal(tr('Cart, 3 items'), 'कार्ट, 3 चीज़ें', 'values are translated too');
  assert.deepEqual(trChildren([link, link]), [link, link]);
  for (const own of ['Mounts a split AC, up to three metres of piping included.', 'Mirrorless camera with 35 mm lens', 'Butter chicken with naan']) assert.equal(tr(own), own, 'what sellers write stays whole');
  assert.equal(tr('Contains gluten, milk.'), 'इसमें है: ग्लूटेन, दूध।');
  read(text, 3);
  assert.equal(tr('Hello, Asha'), 'வணக்கம், Asha');
});
