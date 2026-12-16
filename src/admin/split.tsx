import { lazy, useState, type ComponentType } from 'react';
import { Trouble } from './ui';

/**
 * A page that is fetched when it is first needed. `load` fetches it ahead of time, and then it opens without a gap.
 * After a new release the old files are gone, so a page that can't be fetched loads the admin again, once.
 */
export function split<P extends object>(get: () => Promise<ComponentType<P>>) {
  let here: ComponentType<P> | null = null;
  const load = () => get().then((c) => { here = c; return c; });
  const Later = lazy<ComponentType<any>>(() => load().then((c): { default: ComponentType<any> } => ({ default: c }), () => {
    const last = Number(sessionStorage.getItem('gerz.again')) || 0;
    if (navigator.onLine && Date.now() - last > 60_000) { sessionStorage.setItem('gerz.again', String(Date.now())); location.reload(); return new Promise<never>(() => {}); }
    return { default: () => <Trouble text="Check your internet and try again." again={() => location.reload()} /> };
  })) as unknown as ComponentType<P>;
  const Split = (p: P) => { const [C] = useState<ComponentType<P>>(() => here ?? Later); return <C {...p} />; };
  return Object.assign(Split, { load });
}
