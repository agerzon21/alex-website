/** When what had the focus goes away, because a page opened or a button did its work, the focus goes to the nearest heading instead of getting lost:
 *  otherwise the Tab key starts again at the top of the page, and a screen reader says nothing. */
export function keepFocus(root: HTMLElement) {
  let was: HTMLElement[] = []; // What had the focus, and everything around it.
  const lost = () => was.length > 0 && document.activeElement === document.body, seen = (e: Element) => e.getClientRects().length > 0;
  const look = () => {
    if (!lost()) return;
    const [e] = was;
    // Switched off while it was busy: the focus comes back with it.
    if (seen(e)) { if (!e.matches(':disabled')) e.focus({ preventScroll: true }); return; }
    const to = was.filter(seen).map((x) => [...x.querySelectorAll<HTMLElement>('h1,h2,h3')].find(seen)).find(Boolean);
    if (to) { to.tabIndex = -1; to.focus({ preventScroll: true }); }
  };
  addEventListener('focusin', (e) => { was = []; for (let x = e.target as HTMLElement | null; x; x = x.parentElement) was.push(x); });
  // Somebody clicked beside it: then there is nothing to keep.
  addEventListener('focusout', () => queueMicrotask(() => { if (lost() && seen(was[0]) && !was[0].matches(':disabled')) was = []; else look(); }));
  new MutationObserver(look).observe(root, { childList: true, subtree: true, attributeFilter: ['disabled'] });
}
