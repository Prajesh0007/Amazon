import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skyAt } from './daytime.js';

test('the sky follows the clock, to the minute', () => {
  const at = (hours, minutes) => skyAt(new Date(2026, 11, 25, hours, minutes));
  assert.deepEqual([[5, 29], [5, 30], [6, 29], [6, 30], [12, 0], [17, 29], [17, 30], [19, 29], [19, 30], [23, 59], [0, 0]].map(([h, m]) => at(h, m)), ['night', 'evening', 'evening', 'day', 'day', 'day', 'evening', 'evening', 'night', 'night', 'night']);
});
