import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Pointer, type ReactNode, type RefObject, type TextareaHTMLAttributes } from 'react';
import { addDays, addMonths, clock, longDay, monthName, nameDay, readClock, shortDay, today, weekday } from './time';
import { drop, keep, useNotes } from './store';

const PATHS: Record<string, string> = {
  photo: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 8.5v.01', today: 'M4 6.5h16M4 12h10M4 17.5h7m6.5-1 2 2 3.5-4', inbox: 'M3.5 13.5 6 5h12l2.5 8.5V19h-17zM3.5 13.5H9c0 1.8 1.3 3 3 3s3-1.2 3-3h5.5', clients: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 19.5c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5M16 4.9a3.5 3.5 0 0 1 0 6.2M18 14.9c2 .7 3.2 2.3 3.5 4.6',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7', requests: 'M4 20l1-4.5L15.5 5 19 8.5 8.5 19zM13 7.5l3.5 3.5M13.5 20H20', money: 'M3 6.5h18v11H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.5 12h.01M17.5 12h.01', visitors: 'M4.5 20v-6M9.5 20V9M14.5 20v-8.5M19.5 20V4.5', channels: 'M3.5 5.5h5l7 13h5M3.5 18.5h5l2.5-4.6M14 10.1l1.5-4.6h5M18 3l2.5 2.5L18 8M18 16l2.5 2.5L18 21', assistant: 'M4 5h16v11.5h-8L7.5 20v-3.5H4zM8 9h8M8 12.5h5',
  prices: 'M4 4.5h7.5L20 13l-7 7-8.5-8.5zM8.2 8.7h.01', more: 'M5 12h.01M12 12h.01M19 12h.01', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17.5 19.5 7', left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5', down: 'M6 9.5l6 6 6-6', out: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9',
  chat: 'M4 20l1.3-4A8 8 0 1 1 8.3 18.8ZM9 10.5h6M9 13.5h4', lock: 'M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.25v2', mail: 'M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5', phone: 'M6 3.5h3l1.5 4.5-2 1.5c1 2.5 2.5 4 5 5l1.5-2 4.5 1.5v3c0 1.5-1 2.5-2.5 2.5C10 19.5 4 13.5 3.5 6 3.5 4.5 4.5 3.5 6 3.5Z', file: 'M6 3.5h8l4.5 4.5v12.5H6zM13.5 3.5V8.5h5', link: 'M10 14l4-4M9 10.5 6.5 13a3.5 3.5 0 0 0 5 5L14 15.5M15 13.5l2.5-2.5a3.5 3.5 0 0 0-5-5L10 8.5', guide: 'M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4', edit: 'M4 20l1-4.5L15.5 5 19 8.5 8.5 19z', trash: 'M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13', hidden: 'M3 12c2-4 5.2-6 9-6s7 2 9 6c-2 4-5.2 6-9 6s-7-2-9-6ZM4 4l16 16', shown: 'M3 12c2-4 5.2-6 9-6s7 2 9 6c-2 4-5.2 6-9 6s-7-2-9-6ZM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', undo: 'M8 5 4 9l4 4M4 9h9.5a5.5 5.5 0 0 1 0 11H9', up: 'M12 19V5M6 11l6-6 6 6', copy: 'M8 8h11v12H8zM5 16V4h11', download: 'M12 4v11M7 10.5l5 5 5-5M5 19.5h14', exit: 'M14 4.5H5v15h9M10 12h10M16.5 8.5 20 12l-3.5 3.5', video: 'M3.5 6.5h12v11h-12zM15.5 11l5-3.5v9l-5-3.5', clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2', minus: 'M6 12h12', alert: 'M12 8v5M12 16.5h.01M12 3.5 21.5 20h-19z', help: 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', plug: 'M9 3.5V8M15 3.5V8M6.5 8h11v3a5.5 5.5 0 0 1-11 0zM12 16.5v4', costs: 'M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3zM9 8h6M9 11.5h6M9 15h3.5',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
  // The connections on the Integrations page and the rows of More.
  insta: 'M4 8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16.8 7.2h.01', wa: 'M4 20l1.3-4A8 8 0 1 1 8.3 18.8ZM9.5 8.5c0 3 2.5 6 6 6l1-1.5-2-1-1 .8c-1-.4-1.9-1.3-2.3-2.3l.8-1-1-2z',
  card: 'M3 6h18v12.5H3zM3 10h18M6.5 15h4', db: 'M4.5 6c0-1.4 3.4-2.5 7.5-2.5s7.5 1.1 7.5 2.5-3.4 2.5-7.5 2.5S4.5 7.4 4.5 6ZM4.5 6v12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V6M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5', code: 'M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.5 12h17M12 3.5c2.2 2.3 3.3 5.1 3.3 8.5s-1.1 6.2-3.3 8.5c-2.2-2.3-3.3-5.1-3.3-8.5s1.1-6.2 3.3-8.5Z', spark: 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1L5 10.5l5.1-1.9zM18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z', ad: 'M4 10v4h3l7 4.5v-13L7 10zM17.5 9.5a3.5 3.5 0 0 1 0 5',
  target: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 12h.01', cloud: 'M12 4.5 21 19.5H3z', send: 'M20.5 3.5 3.5 10.5l7 3 3 7zM10.5 13.5l10-10', form: 'M5 3.5h14v17H5zM8.5 8h7M8.5 11.5h7M8.5 15h4',
  expand: 'M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5 13 11M4.5 19.5 11 13', reply: 'M10 7.5 5 12l5 4.5M5 12h9a5 5 0 0 1 5 5v1.5', lift: 'M6 14.5l6-6 6 6',
};
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => <svg className="i" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>;

/* ---- A small panel next to the thing that opened it; on a phone it comes up from the bottom. ---- */
export function usePop() {
  const [open, setOpen] = useState(false), at = useRef<any>(null), shut = useRef(0);
  const close = useCallback(() => { setOpen(false); }, []);
  return { open, at, close, shut, toggle: () => { if (Date.now() - shut.current > 250) setOpen((o) => !o); } };
}
type PopState = ReturnType<typeof usePop>;
/** When the last small panel closed. Safari gives the same Escape to the window behind it, which must stay. */
let popShut = 0;
export function Pop({ pop, children, label, className = '', right = false }: { pop: PopState; children: ReactNode; label: string; className?: string; right?: boolean }) {
  const el = useRef<HTMLDivElement>(null), { at, close, shut } = pop;
  useLayoutEffect(() => {
    const e = el.current!; e.setAttribute('popover', 'auto');
    const place = () => {
      if (innerWidth <= 560) { e.style.cssText = ''; return; }
      e.style.maxHeight = ''; const a = (at.current as HTMLElement).getBoundingClientRect(), w = e.offsetWidth, h = e.offsetHeight, below = innerHeight - a.bottom - 14, up = h > below && a.top > below;
      e.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, right ? a.right - w : a.left))}px`;
      // No room above or below, as on a phone on its side: over the field, with the whole height.
      if (Math.max(below, a.top - 14) < Math.min(h, 260)) { e.style.top = `${Math.max(8, innerHeight - h - 8)}px`; e.style.maxHeight = `${innerHeight - 16}px`; return; }
      e.style.top = up ? `${Math.max(8, a.top - h - 6)}px` : `${a.bottom + 6}px`; e.style.maxHeight = `${Math.max(160, up ? a.top - 14 : below)}px`; e.style.minWidth = `${a.width}px`;
    };
    // Closed by Escape with the focus inside, the focus goes back to what opened it, before the panel goes: Chrome would leave it nowhere. After a click beside it, it is already where the click was.
    const before = (x: Event) => { if ((x as ToggleEvent).newState === 'closed') { shut.current = popShut = Date.now(); if (e.contains(document.activeElement)) (at.current as HTMLElement | null)?.focus({ preventScroll: true }); } }, after = (x: Event) => { if ((x as ToggleEvent).newState === 'closed') close(); };
    e.addEventListener('beforetoggle', before); e.addEventListener('toggle', after); e.showPopover(); place();
    const scrolled = (x: Event) => { if (!e.contains(x.target as Node)) place(); }, grown = new ResizeObserver(place); grown.observe(e);
    addEventListener('resize', place); addEventListener('scroll', scrolled, true);
    return () => { grown.disconnect(); removeEventListener('resize', place); removeEventListener('scroll', scrolled, true); e.removeEventListener('beforetoggle', before); e.removeEventListener('toggle', after); const had = e.contains(document.activeElement); if (e.matches(':popover-open')) e.hidePopover(); if (had) (at.current as HTMLElement | null)?.focus({ preventScroll: true }); };
  }, [at, close, shut, right]);
  return <div ref={el} className={`pop ${className}`} role="dialog" aria-label={label}>{children}</div>;
}

export interface Item { v: string; label: string; hint?: string; dot?: string; icon?: string; bad?: boolean }
/** A list to pick from, by mouse, arrows or typing. */
function Pick({ label, items, value, choose, find, empty }: { label: string; items: Item[]; value?: string; choose: (v: string) => void; find?: string; empty?: string }) {
  const [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null), typed = useRef({ s: '', t: 0 });
  const list = q ? items.filter((i) => `${i.label} ${i.hint ?? ''}`.toLowerCase().includes(q.toLowerCase())) : items;
  useEffect(() => { const b = box.current!; const f = find && matchMedia('(pointer:fine)').matches ? b.querySelector('input') : b.querySelector<HTMLElement>('[aria-selected=true]') ?? b.querySelector<HTMLElement>('[role=option]'); f?.focus({ preventScroll: true }); const s = b.querySelector<HTMLElement>('[aria-selected=true]'); if (s) { const l = s.parentElement!; l.scrollTop = s.offsetTop - l.clientHeight / 2; } }, [find]);
  const keys = (e: KeyboardEvent) => {
    const all = [...box.current!.querySelectorAll<HTMLElement>('[role=option]')], i = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (i === 0 && find) box.current!.querySelector('input')!.focus(); else all[(i - 1 + all.length) % all.length]?.focus(); }
    else if (e.key === 'Home' && i >= 0) { e.preventDefault(); all[0]?.focus(); } else if (e.key === 'End' && i >= 0) { e.preventDefault(); all.at(-1)?.focus(); }
    else if (e.key === 'Enter' && i < 0 && list[0]) { e.preventDefault(); choose(list[0].v); }
    else if (!find && e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) { const t = typed.current; t.s = Date.now() - t.t < 700 ? t.s + e.key : e.key; t.t = Date.now(); all.find((a) => a.textContent!.toLowerCase().startsWith(t.s.toLowerCase()))?.focus(); }
  };
  return (
    <div ref={box} onKeyDown={keys} className="pick">
      {find && <input className="pickfind" value={q} onChange={(e) => setQ(e.target.value)} placeholder={find} aria-label={find} />}
      <div role="listbox" aria-label={label} className="picklist">{list.map((i) => <button type="button" key={i.v} role="option" aria-selected={i.v === value} className={i.bad ? 'bad' : ''} onClick={() => choose(i.v)}>{i.dot && <i className={`dot ${i.dot}`} />}{i.icon && <Icon n={i.icon} />}<span>{i.label}{i.hint && <small>{i.hint}</small>}</span>{i.v === value && <Icon n="check" s={18} />}</button>)}{list.length === 0 && <p className="soft">{empty ?? 'Nothing matches that.'}</p>}</div>
    </div>
  );
}
export function Select({ value, items, set, label, find, none = 'Choose', className = 'field' }: { value: string; items: Item[]; set: (v: string) => void; label: string; find?: string; none?: string; className?: string }) {
  const pop = usePop(), now = items.find((i) => i.v === value);
  return <>
    <button type="button" ref={pop.at} className={`select ${className}`} aria-haspopup="listbox" aria-expanded={pop.open} aria-label={`${label}: ${now?.label ?? none}`} onClick={pop.toggle} onKeyDown={(e) => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !pop.open) { e.preventDefault(); pop.toggle(); } }}>{now?.dot && <i className={`dot ${now.dot}`} />}<span className={now ? '' : 'soft'}>{now?.label ?? none}</span><Icon n="down" s={16} /></button>
    {pop.open && <Pop pop={pop} label={label}><Pick label={label} items={items} value={value} find={find} choose={(v) => { pop.close(); if (v !== value) set(v); }} /></Pop>}
  </>;
}
/** `head`: a line above the choices, such as who is signed in. */
export function Menu({ items, choose, label, children, className = 'ico', right = true, head }: { items: Item[]; choose: (v: string) => void; label: string; children: ReactNode; className?: string; right?: boolean; head?: ReactNode }) {
  const pop = usePop();
  return <><button type="button" ref={pop.at} className={className} aria-label={label} title={label} aria-haspopup="listbox" aria-expanded={pop.open} onClick={pop.toggle}>{children}</button>{pop.open && <Pop pop={pop} label={label} right={right}>{head}<Pick label={label} items={items} choose={(v) => { pop.close(); choose(v); }} /></Pop>}</>;
}
export function Seg<T extends string>({ value, items, set, label, className = '' }: { value: T; items: readonly (readonly [T, ReactNode])[]; set: (v: T) => void; label: string; className?: string }) {
  return <div className={`seg ${className}`} role="group" aria-label={label}>{items.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => v !== value && set(v)}>{l}</button>)}</div>;
}

/* ---- Dates and times ---- */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function MiniMonth({ value, set }: { value: string | null; set: (d: string) => void }) {
  const [at, setAt] = useState(value ?? today()), box = useRef<HTMLDivElement>(null), moved = useRef(false);
  const first = `${at.slice(0, 7)}-01`, start = addDays(first, -weekday(first)), now = today();
  useEffect(() => { if (moved.current || matchMedia('(pointer:fine)').matches) box.current!.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus({ preventScroll: true }); moved.current = false; }, [at]);
  const keys = (e: KeyboardEvent) => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (by && (e.target as HTMLElement).dataset.day) { e.preventDefault(); moved.current = true; setAt(addDays(at, by)); } };
  return (
    <div className="mini" ref={box} onKeyDown={keys}>
      <div className="minihead"><b aria-live="polite">{monthName(at)}</b><button type="button" className="ico" aria-label="Month before" onClick={() => setAt(addMonths(at, -1))}><Icon n="left" s={18} /></button><button type="button" className="ico" aria-label="Month after" onClick={() => setAt(addMonths(at, 1))}><Icon n="right" s={18} /></button></div>
      <div className="minigrid">{DAYS.map((d) => <span key={d} aria-hidden>{d[0]}</span>)}{Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((d) => <button type="button" key={d} data-day={d} tabIndex={d === at ? 0 : -1} aria-label={longDay(d)} aria-current={d === now ? 'date' : undefined} aria-pressed={d === value} className={d.slice(0, 7) === at.slice(0, 7) ? '' : 'other'} onClick={() => set(d)}>{Number(d.slice(8))}</button>)}</div>
    </div>
  );
}
export function DateField({ value, set, label, none = 'No date', clear = true, className = 'field', short = false }: { value: string | null; set: (d: string | null) => void; label: string; none?: string; clear?: boolean; className?: string; /** Without the weekday, for a half-width field on a phone. */ short?: boolean }) {
  const pop = usePop(), go = (d: string | null) => { pop.close(); if (d !== value) set(d); };
  return <>
    <button type="button" ref={pop.at} className={`select ${className}`} aria-label={`${label}: ${value ? longDay(value) : none}`} aria-expanded={pop.open} onClick={pop.toggle}><span className={value ? '' : 'soft'}>{value ? (className === 'inline' || short ? shortDay : nameDay)(value) : none}</span><Icon n="calendar" s={17} /></button>
    {pop.open && <Pop pop={pop} label={label} className="datepop"><div className="quick">{([['Today', 0], ['Tomorrow', 1], ['In a week', 7], ['In two weeks', 14]] as const).map(([l, n]) => <button type="button" key={l} onClick={() => go(addDays(today(), n))}>{l}</button>)}{clear && value && <button type="button" onClick={() => go(null)}>No date</button>}</div><MiniMonth value={value} set={go} /></Pop>}
  </>;
}
export function TimeField({ value, set, label, from }: { value: number; set: (m: number) => void; label: string; from?: number }) {
  const pop = usePop(), [text, setText] = useState(clock(value)), list = useRef<HTMLDivElement>(null);
  useEffect(() => setText(clock(value)), [value]);
  useEffect(() => { if (pop.open) { const l = list.current!, s = l.querySelector<HTMLElement>('[aria-selected=true]') ?? l.querySelector<HTMLElement>('[data-near=true]'); if (s) l.scrollTop = s.offsetTop - 60; } }, [pop.open]);
  const start = from === undefined ? 0 : from + 15, times = Array.from({ length: from === undefined ? 96 : 32 }, (_, i) => start + i * 15).filter((m) => m < 1440 && (from !== undefined || m % 30 === 0));
  const read = () => { const m = readClock(text); if (m === null) setText(clock(value)); else { setText(clock(m)); if (m !== value) set(m); } };
  const span = (m: number) => (from === undefined ? '' : m - from < 60 ? `${m - from} min` : `${(m - from) / 60} h`.replace('.5', '½').replace('.25', '¼').replace('.75', '¾').replace(/^0/, ''));
  return <>
    <input ref={pop.at} className="field time" aria-label={label} value={text} onFocus={(e) => { e.target.select(); }} onClick={() => { if (!pop.open) pop.toggle(); }} onChange={(e) => setText(e.target.value)} onBlur={read} onKeyDown={(e) => { if (e.key === 'Enter') read(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(Math.max(from === undefined ? 0 : from + 15, Math.min(1425, value + (e.key === 'ArrowUp' ? 15 : -15)))); } }} />
    {pop.open && <Pop pop={pop} label={label}><div className="picklist" ref={list} role="listbox">{times.map((m) => <button type="button" role="option" tabIndex={-1} key={m} aria-selected={m === value} data-near={Math.abs(m - value) < 30} onPointerDown={(e) => e.preventDefault()} onClick={() => { pop.close(); set(m); }}><span>{clock(m)}</span>{from !== undefined && <small className="soft">{span(m)}</small>}</button>)}</div></Pop>}
  </>;
}

/* ---- Forms ---- */
export function Field({ label, hint, children, wide = false, group = false }: { label: string; hint?: string; children: ReactNode; wide?: boolean; group?: boolean }) {
  const T = group ? 'div' : 'label';
  return <T className={`f${wide ? ' wide' : ''}`}><span>{label}{hint && <small>{hint}</small>}</span>{children}</T>;
}
export function Area({ value, min = 2, ...o }: { value: string; min?: number } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const el = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const e = el.current!, fit = () => { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px`; }; fit(); let w = e.clientWidth; const r = new ResizeObserver(() => { if (e.clientWidth !== w) { w = e.clientWidth; fit(); } }); r.observe(e); return () => r.disconnect(); }, [value]);
  return <textarea ref={el} rows={min} value={value} {...o} />;
}
/** Whole dollars from what was typed or pasted: "$1,490.00" is 1490 and "99.50" is 100, never 149000 or 9950 (QA sweep 2: the cents became digits). */
const toDollars = (t: string) => { const [whole = '', cents = ''] = t.replace(/[^\d.]/g, '').split('.'); return Math.min(9_999_999, Math.round(Number(`${whole || '0'}.${cents || '0'}`)) || 0); };
export function Dollars({ value, set, label, onBlur }: { value: number; set: (n: number) => void; label: string; onBlur?: () => void }) {
  // While the field has focus it shows what was typed, so a dot stays where it was typed; then the amount, with its commas.
  const [typed, setTyped] = useState<string | null>(null);
  return <span className="dollars"><i aria-hidden>$</i><input inputMode="numeric" aria-label={label} value={typed ?? (value ? value.toLocaleString('en-US') : '')} placeholder="0" onChange={(e) => { setTyped(e.target.value); set(toDollars(e.target.value)); }} onFocus={(e) => e.target.select()} onBlur={() => { setTyped(null); onBlur?.(); }} /></span>;
}
export const Switch = ({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) => <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => set(!on)}><i aria-hidden /><span>{children}</span></button>;
export const Tick = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button type="button" role="checkbox" aria-checked={on} aria-label={label} className="tick" onClick={() => set(!on)}><i><Icon n="check" s={15} /></i></button>;

/** A window in front of the page. It can't be closed by accident once something was typed: not by a tap beside it, and not by Escape. Chrome closes it at a second Escape all the same, and then it is closed here too. */
export function Sheet({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const el = useRef<HTMLDialogElement>(null), touched = useRef(false), id = useId(), down = useRef(false);
  useLayoutEffect(() => { const d = el.current!; d.showModal(); (d.querySelector<HTMLElement>('[data-first]') ?? d.querySelector<HTMLElement>('.sheetbody>:not(header) :is(input,textarea,button)'))?.focus(); return () => d.close(); }, []);
  return (
    <dialog ref={el} className={`sheet${wide ? ' widesheet' : ''}`} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!e.cancelable) return close(); if (e.target !== el.current || Date.now() - popShut <= 80 || el.current!.querySelector('.pop')) return; if (!touched.current) close(); }} onInput={() => { touched.current = true; }} onPointerDown={(e) => { down.current = e.target === el.current; }} onClick={(e) => { if (e.target === el.current && down.current && !touched.current) close(); }}>
      <div className="sheetbody"><header><h2 id={id}>{title}</h2><button type="button" className="ico" aria-label="Close" onClick={close}><Icon n="x" /></button></header>{children}</div>
    </dialog>
  );
}

/* ---- Pieces of a page ---- */
export function Block({ title, count, act, children, id, className = '' }: { title: string; count?: number; act?: ReactNode; children?: ReactNode; id?: string; className?: string }) {
  return <section className={`block ${className}`} id={id}><header><h2>{title}{count ? <span>{count}</span> : null}</h2>{act}</header>{children}</section>;
}
export const Nothing = ({ title, children, act }: { title: string; children?: ReactNode; act?: ReactNode }) => <div className="nothing"><h2>{title}</h2>{children && <p>{children}</p>}{act}</div>;
export const Trouble = ({ text, again }: { text: string; again: () => void }) => <main className="pg"><Nothing title="This didn't load" act={<button className="btn" onClick={again}>Try again</button>}>{text}</Nothing></main>;
export const Bones = ({ n = 4, h = 64, style }: { n?: number; h?: number; style?: CSSProperties }) => <div className="bones" style={style} aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} style={{ height: h }} />)}</div>;
export const Loading = ({ children }: { children: ReactNode }) => <main className="pg" aria-busy="true"><p className="hush" role="status">Loading</p>{children}</main>;
/** A test client (Person.is_test): in no money sum or count, but everything else works for them. Shown beside their name wherever it stands. */
export const TestTag = ({ p }: { p?: { is_test?: boolean } | null }) => (p?.is_test ? <small className="test-tag" title="Test client: not counted">Test</small> : null);
export const STAGE_DOT: Record<string, string> = { new: 'blue', talking: 'violet', quoted: 'amber', won: 'green', lost: 'gray' };

/** An address that may break only after its @, so a narrow line never cuts a name in two. */
export const Mail = ({ to }: { to: string }) => <>{to.split('@').map((x, i) => (i ? <Fragment key={i}>@<wbr />{x}</Fragment> : x))}</>;

export function Notes() {
  const notes = useNotes();
  return <div className="notes" role="status" aria-live="polite">{notes.map((n) => <div key={n.id} className={`note${n.bad ? ' bad' : ''}`} onPointerEnter={() => keep(n.id, true)} onPointerLeave={() => keep(n.id, false)} onFocus={() => keep(n.id, true)} onBlur={() => keep(n.id, false)}><span><Mail to={n.text} /></span>{n.undo && <button onClick={() => { drop(n.id, true); n.undo!(); }}>Undo</button>}{n.go && <a href={n.go.to} onClick={() => drop(n.id)}>{n.go.text}</a>}<button className="ico" aria-label="Close this note" onClick={() => drop(n.id)}><Icon n="x" s={16} /></button></div>)}</div>;
}

/** Drag with a mouse or a pen. Fingers scroll, and have a button for the same thing. Drop targets carry data-drop. */
export function useDrag(done: (id: number, to: string) => void) {
  const cb = useRef(done); cb.current = done;
  return useCallback((id: number) => ({
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
    onPointerDown: (e: Pointer<HTMLElement>) => {
      if (e.button || e.pointerType === 'touch' || (e.target as HTMLElement).closest('[data-still]')) return;
      const el = e.currentTarget, r = el.getBoundingClientRect(), x = e.clientX, y = e.clientY, root = document.documentElement; let ghost: HTMLElement | null = null, over: HTMLElement | null = null;
      const move = (m: PointerEvent) => {
        if (!ghost) { if (Math.hypot(m.clientX - x, m.clientY - y) < 6) return; ghost = el.cloneNode(true) as HTMLElement; ghost.classList.add('ghost'); ghost.style.cssText = `width:${r.width}px;height:${r.height}px;left:${r.left}px;top:${r.top}px`; document.body.append(ghost); el.classList.add('moving'); root.classList.add('dragging'); }
        ghost.style.transform = `translate(${m.clientX - x}px,${m.clientY - y}px)`;
        const t = document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>('[data-drop]') ?? null; if (t !== over) { over?.classList.remove('over'); t?.classList.add('over'); over = t; }
        const s = over?.querySelector<HTMLElement>('[data-scroll]'); if (s) { const b = s.getBoundingClientRect(); if (m.clientY > b.bottom - 40) s.scrollTop += 8; else if (m.clientY < b.top + 40) s.scrollTop -= 8; }
      };
      const end = (drop: boolean) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('keydown', esc, true);
        if (!ghost) return; ghost.remove(); el.classList.remove('moving'); root.classList.remove('dragging'); over?.classList.remove('over');
        const eat = (c: Event) => { c.preventDefault(); c.stopPropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 0);
        if (drop && over) cb.current(id, over.dataset.drop!);
      };
      const up = () => end(true), stop = () => end(false), esc = (k: globalThis.KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); end(false); } };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('keydown', esc, true);
    },
  }), []);
}
/** Follows a media query. */
export function useMedia(query: string) { const [on, set] = useState(() => matchMedia(query).matches); useEffect(() => { const m = matchMedia(query), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [query]); return on; }
export const PHONE = '(max-width:800px),(max-height:500px)';
export const focusOn = (r: RefObject<HTMLElement>) => r.current?.focus();
