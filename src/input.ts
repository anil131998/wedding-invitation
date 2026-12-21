/** Turns any scroll gesture into single steps: one swipe or one turn of the wheel = one section. */
export function onStep(step: (direction: 1 | -1) => void, jump: (to: 'first' | 'last') => void) {
  // --- Touch: one step per swipe, sent as soon as the direction is clear ---
  let startX = 0, startY = 0, active = false;
  addEventListener('touchstart', (e) => {
    active = e.touches.length === 1; // leave pinch-zoom alone
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) { active = false; return; }
    if ((visualViewport?.scale ?? 1) > 1.01) return; // zoomed in: let the page pan
    if (e.cancelable) e.preventDefault();
    if (!active) return;
    const dy = startY - e.touches[0].clientY, dx = startX - e.touches[0].clientX;
    if (Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(dx)) return;
    active = false;
    step(dy > 0 ? 1 : -1);
  }, { passive: false });

  // --- Wheel and trackpad: a trackpad keeps sending events after the fingers lift, 
  //     so wait for a pause or a clearly stronger new push ---
  let lastEvent = 0, lastStep = 0, lastSize = 0;
  addEventListener('wheel', (e) => {
    if (e.ctrlKey) return; // browser zoom
    e.preventDefault();
    const now = performance.now();
    const size = Math.abs(e.deltaY);
    const fresh = now - lastEvent > 120 || (now - lastStep > 900 && size > lastSize * 1.5 + 15);
    lastEvent = now;
    lastSize = size;
    if (size < 3 || !fresh) return;
    lastStep = now;
    step(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  // --- Keyboard ---
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && e.target instanceof HTMLAnchorElement) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) step(1);
    else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === ' ') step(-1);
    else if (e.key === 'Home') jump('first');
    else if (e.key === 'End') jump('last');
    else return;
    e.preventDefault();
  });
}
