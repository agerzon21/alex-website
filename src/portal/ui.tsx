import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { PortalHome } from '../shared/platform';
import { PHASES } from '../shared/platform';
import { LARGEST } from '../shared/files';
import { Tile } from '../site/Arrow';
import { ApiError, onForget, sendFile } from './api';
import { at, type Proj } from './logic';

/** What every page needs: the data, the project in view, and the ways to change things. */
export interface Portal {
  home: PortalHome; project: Proj | null; pick: (id: number) => void; reload: () => Promise<void>;
  /** Shows the new state at once and saves it when Undo is gone, so it can still be taken back. */
  later: (o: { text: string; path: string; body: unknown; show: (h: PortalHome) => PortalHome }) => void;
  /** Saves what could still be taken back, before something is asked for that builds on it. */
  settle: () => Promise<void>;
  say: (text: string, bad?: boolean) => void; signOut: () => void;
}
export const Ctx = createContext<Portal>(null!);
export const usePortal = () => useContext(Ctx);

const PATHS = {
  home: 'M4 11.500 12 5l8 6.500M6.500 10v9h11v-9', window: 'M4 5.500h16v13H4zM4 9.500h16M7 7.500h.1', phone: 'M8 3.500h8v17H8zM11 17.500h2', pen: 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3', chat: 'M4 5.500h16v11h-9L7 20v-3.500H4z', more: 'M5 7h14M5 12h14M5 17h14',
  arrow: 'M4 12h15M13 6l6 6-6 6', out: 'M7 17 17 7M9 7h8v8', check: 'm5 12.500 4.500 4.500L19 7.500', file: 'M6 3.500h8l4 4v13H6zM14 3.500v4h4', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.1', card: 'M3.500 6h17v12h-17zM3.500 10h17M7 14.500h3', help: 'M9 9.500a3 3 0 1 1 4.200 2.700c-.8.400-1.200.9-1.200 1.800M12 17.300v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', back: 'M20 12H5M11 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', down: 'm6 9.500 6 6 6-6', day: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V7M15.500 3.500V7', door: 'M13 4H5v16h8M10 12h10M16.500 8.500 20 12l-3.500 3.500', offer: 'M6 3.500h12v17H6zM9 8.500h6M9 12h6M9 15.500h3', get: 'M12 4v11M7 10.500l5 5 5-5M5 20h14', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400', book: 'M5 4.500h14v15H5zM9 4.500v15M12 9h4M12 12.500h4',
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ n }: { n: IconName }) => <svg className="i" viewBox="0 0 24 24" aria-hidden><path d={PATHS[n]} /></svg>;
export const Face = () => <img className="face" src="/mail/alex.png" width="48" height="48" alt="" />;

/** When the big card has changed, its place is at the top of the page. Called after the change, because Safari stops on its way when the page gets shorter. */
export const toTop = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' as ScrollBehavior : 'smooth' });

/** The one action of a screen, with the finish of the main button on gerz.dev (gold.css). `rests`: without the light, where somebody writes one message after the other. */
const LEAVES: Partial<Record<IconName, 'right' | 'send' | 'down'>> = { arrow: 'right', out: 'send', get: 'down' };
export function Go({ href, icon = 'arrow', busy, rests, children, ...rest }: { href?: string; icon?: IconName; busy?: boolean; rests?: boolean; children: ReactNode; onClick?: () => void; type?: 'submit' | 'button'; id?: string }) {
  const inner = <><span>{children}</span>{busy ? <Dots /> : <Tile d={PATHS[icon]} to={LEAVES[icon] ?? 'still'} />}</>, name = `go gold${rests ? ' rests' : ''}`;
  if (href) return <a className={name} href={href} {...(/^https?:/.test(href) ? { target: '_blank', rel: 'noreferrer' } : {})} {...rest} type={undefined}>{inner}</a>;
  return <button className={name} type="button" aria-disabled={busy || undefined} {...rest} onClick={busy ? (e) => e.preventDefault() : rest.onClick}>{inner}</button>;
}
export const Dots = () => <span className="dots" role="img" aria-label="One moment"><b /><b /><b /></span>;

/** The top of every page, in ink. With more than one project this is also where to switch. */
export function Top({ title, sub, back, children }: { title: ReactNode; sub?: ReactNode; back?: [string, string]; children?: ReactNode }) {
  const { home, project, pick } = usePortal(), h = useRef<HTMLHeadingElement>(null), id = useId();
  useEffect(() => { if (document.documentElement.dataset.moved) h.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="top"><div className="wide">
      {back ? <a className="back" href={back[0]}><Icon n="back" />{back[1]}</a> : project && (home.projects.length > 1
        ? <div className="which"><label htmlFor={id} className="sr">Project</label><select id={id} value={project.id} onChange={(e) => pick(+e.target.value)}>{home.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><Icon n="down" /></div>
        : <p className="which">{project.name}</p>)}
      <h1 ref={h} tabIndex={-1}>{title}</h1>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </div></div>
  );
}

/** The project as a line that is being written: drawn up to today, ending in the cursor from the logo. */
export function Line({ p }: { p: Proj }) {
  const i = at(p), still = i < 0, n = PHASES.length, off = p.phase === 'ended' && !p.live_on, end = p.phase === 'live' || (p.phase === 'ended' && !off);
  const name = p.phase === 'paused' ? 'On pause' : off ? 'Stopped' : p.phase === 'ended' ? 'Finished' : PHASES[i].name, text = p.phase === 'paused' ? 'Nothing is moving right now. Write to me when you want to go on.' : off ? 'We stopped here. What you have paid and received stays on this page.' : p.phase === 'ended' ? 'This project is finished. Thank you for building it with me.' : PHASES[i].client;
  const k = end ? 1 : still ? 0 : (i + 0.5) / n;
  return (
    <div className={`line${still ? ' is-still' : ''}`} style={{ '--k': k } as React.CSSProperties}>
      <div className="rail" aria-hidden><i className="done" />{PHASES.map((x, j) => <i key={x.key} className={`stop${!still && j <= i ? ' past' : ''}`} style={{ left: `${((j + 0.5) / n) * 100}%` }} />)}<i className="cursor"><b /></i></div>
      <ol>{PHASES.map((x, j) => <li key={x.key} className={j === i ? 'now' : j < i ? 'past' : ''} aria-current={j === i ? 'step' : undefined}>{x.name}<span className="sr">{j < i || end ? ', done' : j === i ? ', we are here' : ', later'}</span></li>)}</ol>
      <p className="now-is"><b>{name}.</b> {text}</p>
    </div>
  );
}

/** A text box that grows with what is typed. */
export function Grow({ value, onChange, rows = 3, onSend, ...rest }: { value: string; onChange: (v: string) => void; rows?: number; onSend?: () => void; id: string; placeholder?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean; autoFocus?: boolean; maxLength?: number }) {
  const r = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const t = r.current!, fit = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }; fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit); return () => removeEventListener('resize', fit); }, [value]);
  return <textarea ref={r} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (onSend && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSend(); } }} {...rest} />;
}

export interface Up { key: number; file: File; part: number; state: 'waits' | 'going' | 'lost' | 'done' | 'failed'; why?: string; /** Trying again would change nothing. */ never?: boolean }
/** What is being sent lives outside of the pages, so it goes on, and can still be seen, when somebody looks at another one meanwhile. One shelf for each project and step. */
interface Shelf { list: Up[]; sent: number; seen: number; last: Promise<void> }
const shelves = new Map<string, Shelf>(), ears = new Set<() => void>(), busy = (s: Shelf) => s.list.some((u) => u.state !== 'done' && u.state !== 'failed');
export const uploading = () => [...shelves.values()].some(busy);
onForget(() => shelves.clear());
let count = 0, turn = 0;
const told = () => { turn++; ears.forEach((f) => f()); }, hear = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
addEventListener('beforeunload', (e) => { if (uploading()) e.preventDefault(); });
/** Sends files one after the other and keeps the failed ones, so they can be tried again. */
export function useUploads(project: number | undefined, done: () => void, step?: number) {
  const { say } = usePortal(), id = `${project}:${step ?? ''}`; useSyncExternalStore(hear, () => turn);
  if (!shelves.has(id)) shelves.set(id, { list: [], sent: 0, seen: 0, last: Promise.resolve() });
  const s = shelves.get(id)!;
  useEffect(() => { s.seen++; return () => { s.seen--; }; }, [s]);
  const put = (key: number, o: Partial<Up>) => { s.list = s.list.map((u) => (u.key === key ? { ...u, ...o } : u)); told(); };
  const run = async (ups: Up[]) => {
    let ok = 0, bad = 0;
    for (const u of ups) {
      put(u.key, { state: 'going' });
      try { await sendFile(project!, u.file, (part, lost) => put(u.key, { part, state: lost ? 'lost' : 'going' }), { step }); put(u.key, { state: 'done', part: 1 }); ok++; } catch (e) { const { status, message } = e as ApiError; put(u.key, { state: 'failed', why: message, never: status === 413 || status === 415 }); bad++; }
    }
    s.sent += ok; told(); if (ok) done();
    if (bad && !s.seen) say(bad === 1 ? "One file didn't arrive. You find it where you chose it." : `${bad} files didn't arrive. You find them where you chose them.`, true);
    setTimeout(() => { s.list = s.list.filter((u) => u.state !== 'done'); told(); }, 1500);
  };
  const line = (ups: Up[]) => { s.last = s.last.then(() => run(ups)); };
  return { list: s.list, sent: s.sent, add: (files: File[]) => { const ups = files.map((file) => ({ key: ++count, file, part: 0, state: 'waits' as const })); s.list = [...s.list, ...ups]; told(); line(ups); }, again: (u: Up) => { put(u.key, { state: 'waits', why: undefined }); line([u]); }, drop: (u: Up) => { s.list = s.list.filter((x) => x.key !== u.key); told(); }, busy: busy(s) };
}
export function Uploads({ up }: { up: ReturnType<typeof useUploads> }) {
  if (!up.list.length) return null;
  return <><ul className="ups" aria-live="polite">{up.list.map((u) => (
    <li key={u.key} className={`is-${u.state}`}><div><b>{u.file.name}</b>{u.state === 'failed' ? <span className="bad">{u.why}</span> : <span>{u.state === 'done' ? 'Arrived' : u.state === 'waits' ? 'Comes next' : u.state === 'lost' ? 'No connection. It goes on by itself.' : u.part < 1 ? 'On its way' : 'Almost there'}</span>}</div>
      {u.state === 'failed' && <span className="pair">{!u.never && <button className="link" onClick={() => up.again(u)}>Try again</button>}<button className="ic" onClick={() => up.drop(u)} aria-label={`Remove ${u.file.name}`}><Icon n="x" /></button></span>}
      {(u.state === 'going' || u.state === 'lost') && <i className="bar" style={{ transform: `scaleX(${Math.max(0.04, u.part)})` }} />}</li>
  ))}</ul>{up.busy && <p className="soft keep">Please keep this page open until everything has arrived.</p>}</>;
}
/** What may come, in one line. */
export const Fits = () => <p className="soft fits">Photos, logos, texts, PDFs: straight from your phone, up to {LARGEST / 1e6}{'\u00a0'}MB each. Larger photos are made smaller by themselves.</p>;
/** A button that opens the phone's own picker: camera, pictures or files. */
export function Pick({ children, onFiles, images, amber, icon = 'plus', multiple = true }: { children: ReactNode; onFiles: (f: File[]) => void; images?: boolean; amber?: boolean; icon?: IconName; multiple?: boolean }) {
  const r = useRef<HTMLInputElement>(null);
  return <>{amber ? <Go icon={icon} onClick={() => r.current!.click()}>{children}</Go> : <button type="button" className="calm" onClick={() => r.current!.click()}><Icon n={icon} />{children}</button>}
    <input ref={r} type="file" hidden multiple={multiple} accept={images ? 'image/*' : undefined} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} /></>;
}

/** Text as Alex typed it: paragraphs, "- " lists, and web addresses that can be tapped. */
export function Words({ text }: { text: string }) {
  const link = (s: string) => s.split(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer">{x.replace(/^https?:\/\/(www\.)?/, '')}</a> : x));
  return <div className="words">{text.trim().split(/\n{2,}/).map((s, i) => { const l = s.split('\n'), num = l.every((x) => /^\d+[.)] /.test(x)); if (num || l.every((x) => /^[-•] /.test(x))) { const li = l.map((x, j) => <li key={j}>{link(x.replace(/^(\d+[.)]|[-•]) /, ''))}</li>); return num ? <ol key={i}>{li}</ol> : <ul key={i}>{li}</ul>; } return <p key={i}>{l.map((x, j) => <span key={j}>{j > 0 && <br />}{link(x)}</span>)}</p>; })}</div>;
}
export const Empty = ({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) => <div className="empty"><Icon n={icon} /><div><h3>{title}</h3>{children}</div></div>;
/** A row that leads somewhere. */
export const Row = ({ href, icon, title, text, dot, onClick, out }: { href?: string; icon: IconName; title: ReactNode; text?: ReactNode; dot?: boolean; onClick?: () => void; out?: boolean }) => {
  const inner = <><Icon n={icon} /><span className="t"><b>{title}</b>{text && <span>{text}</span>}</span>{dot && <i className="dot"><span className="sr">New</span></i>}<Icon n={out ? 'out' : 'arrow'} /></>;
  return href ? <a className="row" href={href} {...(out ? { target: '_blank', rel: 'noreferrer' } : {})}>{inner}</a> : <button className="row" onClick={onClick}>{inner}</button>;
};
