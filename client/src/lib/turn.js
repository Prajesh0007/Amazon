import { SERVICES } from './services';

const DEPTH = [[/^\/$/, 0], [/^\/(product|orders|checkout)\/./, 3], [/^\/(checkout|login|register)/, 2]];
const depthOf = (path) => DEPTH.find(([pattern]) => pattern.test(path))?.[1] ?? 1;

/** Which way the page should turn: sideways between shops, in or out between a list and an item. */
export function turnBetween(from, to) {
  const [a, b] = [from, to].map((path) => SERVICES.findIndex((service) => service.path === path));
  if (a >= 0 && b >= 0) return b > a ? 'next' : 'back';
  const step = depthOf(to) - depthOf(from);
  if (step === 0) return 'over';
  return step > 0 ? 'in' : 'out';
}
