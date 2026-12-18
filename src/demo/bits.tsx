import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';

/*
 * What every demo is made of. Everything stays in memory: nothing is ever sent or saved, and "Start over" draws the widget anew.
 * One button (.btn), one kind of choice (.chip), a link-like button (.lnk), and two frames: a browser window and a phone.
 */

/** Vero Photography is real: her photos, made-up clients. Credit her wherever one of these shows (export `photos = true` from the widget). */
export const VERO = { name: 'Vero Photography', owner: 'Veronika', host: 'vero.photography', credit: 'Photography by Veronika Polbina' };
/** Made-up businesses for what Vero doesn't have. They never get a real photo. */
export const SALON = { name: 'Curlew', what: 'hair salon', owner: 'Maren', host: 'curlew-salon.com' };
export const STUDIO = { name: 'Clayhouse', what: 'pottery studio', owner: 'Ines', host: 'clayhouse.studio' };
export const NURSERY = { name: 'Fernway', what: 'plant nursery', owner: 'Theo', host: 'fernway.garden' };
export const CLUB = { name: 'Stride', what: 'running club app', owner: 'Dana', host: 'stride.run' };

export interface Pic { src: string; alt: string; w: number; h: number }
const pic = (name: string, alt: string, w: number, h: number): Pic => ({ src: `/demo/p/${name}.webp`, alt, w, h });
/** Vero's photos, 720 px wide. Nothing from briefs/*\/assets/source, no children. */
export const PHOTOS = {
  camera: pic('couple-back-camera-ocean-view', 'A couple seen from behind, looking at the ocean', 720, 532),
  shadow: pic('shadow-play-portrait', 'A portrait with a play of light and shadow', 720, 546),
  running: pic('newlyweds-running-sea', 'Newlyweds running along the sea', 720, 480),
  veil: pic('bride-flowers-veil', 'A bride with flowers and a veil', 720, 432),
  lotus: pic('lotus-pond-reflection-newlyweds', 'Newlyweds reflected in a lotus pond', 720, 480),
  embrace: pic('loving-wedding-embrace-bw', 'A wedding embrace in black and white', 720, 453),
  glacier: pic('blue-gown-majesty-glacier', 'A woman in a blue gown in front of a glacier', 720, 1133),
  poppy: pic('red-gown-poppy-field', 'A woman in a red gown in a poppy field', 720, 701),
  horse: pic('horse-riding-scenic-shoreline', 'A rider on a horse along the shore', 720, 480),
};
export const Photo = ({ p, className, sizes = '(max-width: 700px) 90vw, 420px', lazy = true }: { p: Pic; className?: string; sizes?: string; lazy?: boolean }) =>
  <img className={className} src={p.src} alt={p.alt} width={p.w} height={p.h} sizes={sizes} {...(lazy ? { loading: 'lazy' as const } : {})} decoding="async" />;

/** Made-up money of made-up businesses. Never one of gerz.dev's own prices. */
export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** The one button. `quiet`: the same shape, outlined, for the second choice beside it. */
export const Btn = ({ children, quiet, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) =>
  <button type="button" className={cx('btn', quiet && 'q', className)} {...p}>{children}</button>;
/** A button that reads like a link, for small things. */
export const Lnk = ({ children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={cx('lnk', className)} {...p}>{children}</button>;
/** One choice of several, pressed or not. */
export const Chip = ({ on, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) =>
  <button type="button" aria-pressed={on} className={cx('chip', className)} {...p}>{children}</button>;

/** A row of chips where exactly one is on. */
export function Seg<T extends string>({ label, options, value, set, className }: { label: string; options: readonly (readonly [T, ReactNode])[]; value: T; set: (v: T) => void; className?: string }) {
  return <div className={cx('seg', className)} role="group" aria-label={label}>{options.map(([k, l]) => <Chip key={k} on={k === value} onClick={() => set(k)}>{l}</Chip>)}</div>;
}

/** A browser window around a website. */
export const Browser = ({ host, children, className, path = '' }: { host: string; children: ReactNode; className?: string; path?: string }) => (
  <div className={cx('frame-win', className)}>
    <p className="frame-bar" aria-hidden><i /><i /><i /><span>{host}{path}</span></p>
    <div className="frame-in">{children}</div>
  </div>
);
/** A phone around an app or a page. `label` names it for screen readers, such as "The client's phone". */
export const Phone = ({ children, label, className, dark }: { children: ReactNode; label?: string; className?: string; dark?: boolean }) => (
  <div className={cx('frame-ph', dark && 'dark', className)} role={label ? 'group' : undefined} aria-label={label}>
    <div className="frame-in">{children}</div>
  </div>
);
/** Two views side by side on a wide screen, one at a time with a switch on a narrow one, such as the client and the owner. */
export function Two({ a, b, labels, at, set }: { a: ReactNode; b: ReactNode; labels: [string, string]; at?: 0 | 1; set?: (i: 0 | 1) => void }) {
  const [mine, setMine] = useState<0 | 1>(0), now = at ?? mine, go = set ?? setMine;
  return (
    <div className="two-views" data-at={now}>
      <Seg label="Which side" className="two-switch" options={[['0', labels[0]], ['1', labels[1]]] as const} value={String(now) as '0' | '1'} set={(v) => go(Number(v) as 0 | 1)} />
      <div className="two-a"><p className="two-label" aria-hidden>{labels[0]}</p>{a}</div>
      <div className="two-b"><p className="two-label" aria-hidden>{labels[1]}</p>{b}</div>
    </div>
  );
}

/** A labelled text field. */
export const Field = ({ label, value, set, type = 'text', area, placeholder, className, ...p }: { label: string; value: string; set: (v: string) => void; type?: string; area?: boolean; placeholder?: string; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) => (
  <label className={cx('field', className)}><span>{label}</span>
    {area ? <textarea value={value} placeholder={placeholder} rows={3} onChange={(e) => set(e.target.value)} /> : <input type={type} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} {...p} />}
  </label>
);

/** A message that comes in from the top of a frame for a few seconds, like a phone's notification. */
export function Toast({ children, onTap, gone }: { children: ReactNode; onTap?: () => void; gone?: () => void }) {
  // Goes once, five seconds after it came, whatever the widget draws meanwhile.
  const t = useTimers(), last = useRef(gone);
  last.current = gone;
  useEffect(() => { t(() => last.current?.(), 5000); }, [t]);
  return onTap ? <button type="button" className="toast" onClick={onTap}>{children}</button> : <div className="toast" role="status">{children}</div>;
}

/** setTimeout that ends with the widget, so "Start over" leaves nothing running. */
export function useTimers() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => { ids.current.forEach(clearTimeout); ids.current = []; }, []);
  return useCallback((fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)); }, []);
}

/** A made-up face: initials on a soft color. */
const SHADES = ['#f3d9c4', '#d6e4f0', '#dfe9d3', '#efd6e3', '#e6e0f5', '#f6e7bf'];
export const Face = ({ name, size = 36 }: { name: string; size?: number }) => {
  const n = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return <span className="face" aria-hidden style={{ width: size, height: size, fontSize: size * 0.4, background: SHADES[n % SHADES.length] }}>{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>;
};
/** A neutral placeholder for a picture of a made-up business: a soft shape and a word. */
export const Blank = ({ label, hue = 30, ratio = '4 / 3', className }: { label: string; hue?: number; ratio?: string; className?: string }) =>
  <div className={cx('stand-in', className)} role="img" aria-label={label} style={{ aspectRatio: ratio, background: `linear-gradient(135deg, hsl(${hue} 45% 88%), hsl(${hue + 25} 40% 78%))` }}><span aria-hidden>{label}</span></div>;

/** Says what just happened, for screen readers too. */
export const Said = ({ children }: { children: ReactNode }) => <p className="said" role="status">{children}</p>;
