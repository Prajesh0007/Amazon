/*
 * Whether a card number can be real, worked out in the browser. Nothing typed here is sent or kept: the payment itself
 * happens in the bank's own window.
 */
const NETWORKS = [
  ['RuPay', /^(508[5-9]|60(69[89]|8[0-4]|8500|80|81|82)|65(2[1-9]|3[0-4])|817|353|356)/, [16], 3],
  ['American Express', /^3[47]/, [15], 4],
  ['Diners Club', /^3(0[0-5]|[68])/, [14], 3],
  ['Mastercard', /^(5[1-5]|2(22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720))/, [16], 3],
  ['Maestro', /^(50|5[6-9]|6[37])/, [12, 13, 14, 15, 16, 17, 18, 19], 3],
  ['Discover', /^6(011|4[4-9]|5)/, [16], 3],
  ['Visa', /^4/, [13, 16, 19], 3],
];
export const digitsOf = (text) => text.replace(/\D/g, '');

/** Luhn's check: doubling every second digit from the right catches any single wrong digit and most swapped ones. */
export const luhn = (digits) => /^\d{12,19}$/.test(digits) && [...digits].reverse().reduce((sum, digit, i) => {
  const value = Number(digit) * (i % 2 ? 2 : 1);
  return sum + (value > 9 ? value - 9 : value);
}, 0) % 10 === 0;

export const networkOf = (digits) => { const [name, , lengths, cvv] = NETWORKS.find(([, start]) => start.test(digits)) || []; return name && { name, lengths, cvv }; };

/** What is wrong with a card, by field, or an empty object. */
export function cardProblems({ number, expiry, cvv }, now = new Date()) {
  const problems = {};
  const digits = digitsOf(number);
  const network = networkOf(digits);
  if (!network) problems.number = 'No card starts with these digits.';
  else if (!network.lengths.includes(digits.length)) problems.number = `A ${network.name} card has ${network.lengths.length > 3 ? '12 to 19' : network.lengths.join(' or ')} digits.`;
  else if (!luhn(digits) || /^(\d)\1+$/.test(digits)) problems.number = 'One of the digits is wrong. Check the number again.';
  const [, month, year] = expiry.match(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/) || [];
  if (!month) problems.expiry = 'Write it like 08/29.';
  else if (new Date(2000 + Number(year), Number(month), 1) <= now) problems.expiry = 'This card has expired.';
  else if (2000 + Number(year) > now.getFullYear() + 20) problems.expiry = 'That is too far ahead. Check the year.';
  if (digitsOf(cvv).length !== (network?.cvv || 3)) problems.cvv = `The CVV has ${network?.cvv || 3} digits.`;
  return problems;
}
