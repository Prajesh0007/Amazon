const STEPS = 24;
const POINTS = 28;

/** The new page's edge at one moment: a swell that rolls down from the top of the screen. */
const edge = (part) => {
  const front = -14 + part * 128;
  const points = Array.from({ length: POINTS + 1 }, (_, i) => {
    const across = 1 - i / POINTS;
    const swell = Math.sin(across * 9 + part * 11) * 5.5 + Math.sin(across * 21 - part * 15) * 2.2 + Math.sin(across * 3 + part * 4) * 5;
    return `${(across * 100).toFixed(1)}% ${(front + swell).toFixed(2)}%`;
  });
  return `polygon(0% -40%, 100% -40%, ${points.join(', ')})`;
};

/** Changes the page under a wave of the new colours. Browsers without view transitions, and people who want less motion, get it at once. */
export default function wave(change) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  const root = document.documentElement;
  root.dataset.turn = 'wave';
  const turn = document.startViewTransition(async () => {
    change();
    await new Promise((painted) => setTimeout(painted, 30)); // Lets the page draw itself in the new colours.
  });
  turn.ready.then(() => root.animate({ clipPath: Array.from({ length: STEPS + 1 }, (_, i) => edge(i / STEPS)) }, { duration: 1150, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  return turn.finished.finally(() => { if (root.dataset.turn === 'wave') delete root.dataset.turn; });
}
