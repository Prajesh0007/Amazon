import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardProblems, luhn, networkOf } from './card.js';

const now = new Date('2026-12-25');
const check = (number, expiry = '08/29', cvv = '123') => Object.keys(cardProblems({ number, expiry, cvv }, now));

test('published test numbers of each network pass, and one wrong digit does not', () => {
  for (const [number, name, cvv] of [['4111 1111 1111 1111', 'Visa'], ['5555 5555 5555 4444', 'Mastercard'], ['2223 0031 2200 3222', 'Mastercard'], ['3782 822463 10005', 'American Express', '1234'], ['3056 9309 0259 04', 'Diners Club'], ['6011 1111 1111 1117', 'Discover'], ['6527 6589 0000 1005', 'RuPay']]) {
    const digits = number.replace(/ /g, '');
    assert.ok(luhn(digits), number);
    assert.equal(networkOf(digits).name, name, number);
    assert.deepEqual(check(number, '08/29', cvv), [], number);
  }
  for (let i = 0; i < 16; i += 1) { const wrong = [...'4111111111111111']; wrong[i] = String((Number(wrong[i]) + 3) % 10); assert.equal(luhn(wrong.join('')), false); }
  assert.deepEqual(check('4111 1111 1111 1112'), ['number']);
  assert.deepEqual(check('4111 1111 1111'), ['number'], 'too short');
  assert.deepEqual(check('0000 0000 0000 0000'), ['number']);
});

test('a card works until the last day of its month, and the CVV has the right length', () => {
  assert.deepEqual(check('4111111111111111', '12/26'), []);
  assert.deepEqual(check('4111111111111111', '11/26'), ['expiry']);
  assert.deepEqual(check('4111111111111111', '13/29'), ['expiry']);
  assert.deepEqual(check('4111111111111111', '08/29', '1234'), ['cvv']);
  assert.deepEqual(check('378282246310005', '08/29', '123'), ['cvv']);
});
