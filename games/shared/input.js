/**
 * Unified keyboard and touch swipe helpers with automatic cleanup.
 */

/**
 * Listen for swipe gestures on a target element.
 * @param {HTMLElement} target
 * @param {(direction: 'up' | 'down' | 'left' | 'right') => void} onDirection
 * @param {{ threshold?: number }} [options]
 * @returns {() => void} unsubscribe
 */
export function onSwipe(target, onDirection, { threshold = 24 } = {}) {
  let startX = 0;
  let startY = 0;
  let active = false;

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    active = true;
  };

  const onTouchEnd = (e) => {
    if (!active || e.changedTouches.length === 0) return;
    active = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      onDirection(dx > 0 ? 'right' : 'left');
    } else {
      onDirection(dy > 0 ? 'down' : 'up');
    }
  };

  target.addEventListener('touchstart', onTouchStart, { passive: true });
  target.addEventListener('touchend', onTouchEnd, { passive: true });

  return () => {
    target.removeEventListener('touchstart', onTouchStart);
    target.removeEventListener('touchend', onTouchEnd);
  };
}

/**
 * Listen for keydown events on window and map keys to handlers.
 * Automatically ignores input/textarea/select targets unless opted in.
 * @param {Record<string, (e: KeyboardEvent) => void>} handlers
 * @param {{ ignoreInputs?: boolean, preventDefault?: boolean }} [options]
 * @returns {() => void} unsubscribe
 */
export function onKeys(handlers, { ignoreInputs = true, preventDefault = true } = {}) {
  const listener = (e) => {
    if (ignoreInputs) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
    }
    const fn = handlers[e.key] || handlers[e.key.toLowerCase()];
    if (!fn) return;
    if (preventDefault) e.preventDefault();
    fn(e);
  };

  window.addEventListener('keydown', listener);
  return () => window.removeEventListener('keydown', listener);
}
