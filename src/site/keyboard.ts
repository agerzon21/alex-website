/**
 * Closes the phone's keyboard when people scroll away from the field they were writing in. Android leaves it up forever otherwise.
 * Only a finger counts, never the scrolling that the page or the browser does to bring the field into view.
 */
const AWAY = 56;
/** Where the visible part of the page begins. With the keyboard open, Android moves that part before it scrolls the page. */
const top = () => window.visualViewport?.pageTop ?? scrollY;
export const closeKeyboard = () => {
  let from: { x: number; y: number; top: number } | null = null;
  const field = () => { const f = document.activeElement; return f instanceof HTMLElement && f.matches('input:not([type=checkbox],[type=radio]),textarea') ? f : null; };
  addEventListener('touchstart', (e) => {
    const f = field(), p = e.touches[0];
    // Inside the field itself a finger moves the text or the cursor, unless there is nothing to scroll in it.
    const own = f && f.contains(e.target as Node) && f.scrollHeight > f.clientHeight + 2;
    // On the screen, not on the page: while the visible part moves along with the finger, its place on the page stays the same.
    from = f && e.touches.length === 1 && !own ? { x: p.screenX, y: p.screenY, top: top() } : null;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    const p = e.touches[0];
    if (!from || Math.abs(p.screenY - from.y) < AWAY || Math.abs(p.screenY - from.y) < Math.abs(p.screenX - from.x) || Math.abs(top() - from.top) < 8) return;
    from = null;
    field()?.blur();
  }, { passive: true });
};
