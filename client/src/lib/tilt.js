/**
 * Tells the card under the mouse where the pointer is, so motion.css can lean it that way.
 * One listener for the whole page. Touch screens and people who prefer less motion are left alone.
 */
export function startTilt() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  let card = null;
  const release = () => {
    card?.style.removeProperty('--px');
    card?.style.removeProperty('--py');
    card = null;
  };
  document.addEventListener('pointermove', (event) => {
    const next = event.target.closest?.('.tilt') || null;
    if (next !== card) release();
    if (!next) return;
    card = next;
    const box = next.getBoundingClientRect();
    next.style.setProperty('--px', (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
    next.style.setProperty('--py', (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(3));
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', release);
}
