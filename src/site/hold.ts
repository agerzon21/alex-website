/** One switch for everything on the page that moves by itself (the buttons: still.tsx). Without React, because the reading pages have none. */
const all = new Set<() => void>();
export const hold = {
  on: false,
  listen: (fn: () => void) => { all.add(fn); return () => { all.delete(fn); }; },
  turn() { hold.on = !hold.on; document.documentElement.classList.toggle('is-still', hold.on); all.forEach((fn) => fn()); },
};
export const holdName = (on: boolean) => on ? 'Play everything that moves' : 'Pause everything that moves';
