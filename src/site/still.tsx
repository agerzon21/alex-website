import { useEffect, useState, useSyncExternalStore } from 'react';

/** One switch for everything on the page that moves by itself. An opened project was asked for, so it goes on and has its own pause button. */
let still = false;
const all = new Set<() => void>(), listen = (fn: () => void) => { all.add(fn); return () => { all.delete(fn); }; };
export const useStill = () => useSyncExternalStore(listen, () => still, () => false);
const NEVER = {};
/**
 * Whether a part of the page has to hold still. One that only now comes on the screen, or shows something else (`what`), first gets `time` milliseconds to draw itself,
 * always less than five seconds. Otherwise it would stay empty.
 */
export function useStopped(seen: boolean, what: unknown = 0, time = 1500) {
  const on = useStill(), [drawn, setDrawn] = useState<unknown>(NEVER);
  useEffect(() => {
    if (!seen) return setDrawn(NEVER);
    if (!on) return setDrawn(what);
    const t = setTimeout(() => setDrawn(what), time);
    return () => clearTimeout(t);
  }, [seen, on, what, time]);
  return on && drawn === what;
}
/** In the corner of the scenes in the prices. In the header, with words, it only shows when the Tab key comes to it. */
export function Still({ words = false }: { words?: boolean }) {
  const on = useStill(), name = on ? 'Play everything that moves' : 'Pause everything that moves';
  return (
    <button type="button" className={words ? 'hold' : 'pause'} aria-label={words ? undefined : name} onClick={(e) => { e.stopPropagation(); still = !still; document.documentElement.classList.toggle('is-still', still); all.forEach((fn) => fn()); }}>
      {words ? name : <svg viewBox="0 0 24 24" aria-hidden>{on ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}</svg>}
    </button>
  );
}
