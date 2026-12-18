import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FEATURES, WARN, type Feature } from './features';
import { Chip } from './Does';
import { reducedMotion } from './loop';
import { Status } from './Phone';
import { onDevice, screen } from './pic';
import { PROJECTS, type ProjectId } from './projects';


/** A recording over its own first frame, so a browser that won't play it still shows a picture. */
function Film({ name, now, play, sizes }: { name: string; now: boolean; play: boolean; sizes?: string }) {
  const v = useRef<HTMLVideoElement>(null), [on, setOn] = useState(false), still = !play || reducedMotion();
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (!now) { el.pause(); return; }
    el.currentTime = name === 'caught' ? 1.3 : 0; // The vote starts a moment in.
    el.play().then(() => setOn(true), () => setOn(false));
  }, [now, still, name]);
  return <>
    <img {...screen(`${name}-${still ? 'e' : 'p'}`, sizes)} alt="" />
    {!still && <video ref={v} className={on ? 'on' : ''} src={`/play/${name}.mp4`} muted playsInline preload={now ? 'auto' : 'none'} tabIndex={-1} aria-hidden />}
  </>;
}

/** A role card lying on the table: face down first, then it turns over. */
function Flip({ table, card, now, wait }: { table: string; card: string; now: boolean; wait: number }) {
  const [up, setUp] = useState(wait === 0);
  useEffect(() => {
    // In the tour the cards already lie face up.
    if (!now || wait === 0) return;
    const t = setTimeout(() => setUp(true), wait);
    return () => { clearTimeout(t); setUp(false); };
  }, [now, wait]);
  return <><img {...screen(table)} alt="" /><div className={`turn${up ? ' up' : ''}`}><div><img {...screen('card-back')} alt="" /><img {...screen(`card-${card}`)} alt="" /></div></div></>;
}

/** Two pictures, the second a moment after the first. */
function Then({ a, b, now }: { a: string; b: string; now: boolean }) {
  const [second, setSecond] = useState(false);
  useEffect(() => {
    if (!now) return;
    const t = setTimeout(() => setSecond(true), 1500);
    return () => { clearTimeout(t); setSecond(false); };
  }, [now]);
  return <><img {...screen(a)} alt="" /><img className={`second${second ? ' on' : ''}`} {...screen(b)} alt="" /></>;
}

/** What one screen shows. The kinds are explained in features.ts. */
function Shot({ shot, now, play, sizes, wait = 900 }: { shot: string; now: boolean; play: boolean; sizes?: string; wait?: number }) {
  const [kind, rest] = shot.includes(':') ? [shot.slice(0, shot.indexOf(':')), shot.slice(shot.indexOf(':') + 1)] : ['', shot];
  if (kind === 'film') return <Film name={rest} now={now} play={play} sizes={sizes} />;
  if (kind === 'flip') { const [table, card] = rest.split(':'); return <Flip table={table} card={card} now={now} wait={wait} />; }
  if (kind === 'then') { const [a, b] = rest.split(','); return <Then a={a} b={b} now={now} />; }
  if (kind === 'roll') return <><div className="roll"><img className={now ? 'go' : ''} {...screen(rest, sizes)} alt="" /></div><img className="roll-bar" src="/play/w-bar.webp" alt="" /></>;
  return <img {...screen(shot, sizes)} alt="" />;
}

type Kind = 'ios' | 'droid' | 'web';
const Bars = ({ c }: { c: string }) => <svg className="droid-bar" viewBox="0 0 412 40" aria-hidden><text x={24} y={26} fontSize={15} fontWeight={600} fontFamily="system-ui,sans-serif" fill={c}>9:41</text><path d="M338 28l14-14v14zM360 18c5-5 13-5 18 0l-9 10z" fill={c} /><rect x={384} y={13} width={9} height={15} rx={2} fill={c} /></svg>;

/** One device with its frame. `shots` are stacked; only the one that is `now` shows. */
export function Device({ kind, shots, light, host, wait, films = true }: { /** Recordings are only fetched for somebody who is looking at the project. */ films?: boolean; kind: Kind; shots: { key: number; shot: string; state: 'now' | 'was' | 'next'; sizes?: string; x?: number }[]; light: boolean; host: string; wait?: number }) {
  const ink = light ? '#1d1a17' : '#fff';
  return (
    <div className={`dev ${kind}`}>
      {kind === 'web' ? <div className="web-bar"><i /><i /><i /><span>{host}</span></div> : <><i className="dk k1" /><i className="dk k2" /></>}
      <div className="dev-glass">
        {shots.map((s) => <div key={s.key} className={`shot ${s.state}${s.shot === 'film:draw' || s.shot === 'film:caught' ? ' low' : ''}`} style={s.x === undefined ? undefined : { '--fx': `${s.x}%` } as CSSProperties}><Shot shot={s.shot} now={s.state === 'now'} play={films} sizes={s.sizes} wait={wait} /></div>)}
        {kind === 'ios' && <><svg className="ios-bar" viewBox="0 0 402 60" aria-hidden><Status c={ink} /></svg><i className="pill" /></>}
        {kind === 'droid' && <><Bars c={ink} /><i className="dot" /></>}
      </div>
    </div>
  );
}

/** How wide the pictures are shown where a window and an iPhone stand together: on small screens the window makes room and the iPhone is small. */
const TOGETHER: Partial<Record<Kind, string>> = { web: onDevice('min(84vw, 552px)', 1600), ios: onDevice('120px', 700) };
const host = (id: ProjectId) => PROJECTS.find((p) => p.id === id)?.host ?? '';
/** These pages are white, so the clock on their phones is dark. */
export const isLight = (id: ProjectId) => ['vero', 'neptolab', 'wellinhaled', 'whathelped'].includes(id);

/** The devices of one feature, standing still: for the tour. */
export function Still({ id, f, now }: { id: ProjectId; f: Feature; now: boolean }) {
  return <>{(['web', 'ios', 'droid'] as Kind[]).map((k) => f[k] && <Device key={k} kind={k} shots={[{ key: 0, shot: f[k]!, state: 'now', x: f.x }]} light={isLight(id)} host={host(id)} wait={0} films={now} />)}</>;
}

interface Props { id: ProjectId; at: number; go: (n: number) => void; running: boolean; /** Somebody chose a part, so it stays. */ held: boolean; hold: (on: boolean) => void; /** Words and the pause button. */ words: boolean; films: boolean }

/** An iPhone, an Android phone and a browser window that walk through a project together. */
export default function Devices({ id, at, go, running, held, hold, words, films }: Props) {
  const list = FEATURES[id]!, f = list[at], was = useRef(at), [prev, setPrev] = useState<number | null>(null), [ahead, setAhead] = useState(false);
  // The next pictures load once the page has settled and somebody is looking.
  useEffect(() => { if (!running) return; const t = setTimeout(() => setAhead(true), 2400); return () => clearTimeout(t); }, [running]);
  useEffect(() => { if (was.current !== at) { setPrev(was.current); was.current = at; } }, [at]);
  useEffect(() => {
    if (!running || held || reducedMotion()) return;
    const t = setTimeout(() => go((at + 1) % list.length), (f.s ?? 4.8) * 1000);
    return () => clearTimeout(t);
  }, [at, running, held, go, list.length, f.s]);
  const stack = (k: Kind) => {
    const out: { key: number; shot: string; state: 'now' | 'was' | 'next'; sizes?: string; x?: number }[] = [], next = (at + 1) % list.length;
    // A device that has nothing to show keeps its last picture while it leaves.
    const last = f[k] ? prev : prev !== null && list[prev][k] ? prev : null;
    if (last !== null && last !== at && list[last][k]) out.push({ key: last, shot: list[last][k]!, state: f[k] ? 'was' : 'now' });
    if (f[k]) out.push({ key: at, shot: f[k]!, state: 'now' });
    if (ahead && next !== last && next !== at && list[next][k]) out.push({ key: next, shot: list[next][k]!, state: 'next' });
    return out.map((s) => ({ ...s, x: list[s.key].x, sizes: list[s.key].web && list[s.key].ios ? TOGETHER[k] : undefined })).sort((a, b) => a.key - b.key);
  };
  return (
    <div className={`play${words ? ' worded' : ''}`} data-mode={f.web ? 'web' : 'duo'} data-ios={f.ios ? '' : undefined}>
      <div className="devs" aria-hidden>{(['web', 'droid', 'ios'] as Kind[]).map((k) => list.some((x) => x[k]) && <Device key={k} kind={k} shots={stack(k)} light={isLight(id)} host={host(id)} wait={k === 'droid' ? 1500 : 1000} films={films} />)}</div>
      {WARN[id] && <p className="warn">{WARN[id]}</p>}
      {words && (
        <div className="words-on">
          <div key={at} style={{ '--s': `${f.s ?? 4.8}s` } as CSSProperties}><h3 aria-level={2}><Chip g={f.g} k={f.k} />{f.title}</h3><p>{f.text}</p></div>
          {!reducedMotion() && <button className="pause" onClick={(e) => { e.stopPropagation(); hold(!held); }} aria-label={held ? 'Play the walk-through' : 'Pause the walk-through'}><svg viewBox="0 0 24 24" aria-hidden>{held ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}</svg></button>}
        </div>
      )}
    </div>
  );
}
