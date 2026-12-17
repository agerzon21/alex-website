import { Arrow } from './Arrow';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Project } from './projects';
import { isPhone, reducedMotion } from './loop';
import { ADS } from './ads';
import Book from './Book';
import { FEATURES } from './features';
import Story from './Story';
import Tour from './Tour';
import Read from './Read';

/** Counts up to a figure such as "6,327" or "4,500+", keeping its formatting. A year stands still. */
function Count({ value }: { value: string }) {
  const plain = /^(?!20\d\d$)[\d,]+\+?$/.test(value);
  const [shown, setShown] = useState(reducedMotion() || !plain ? value : '0');
  useEffect(() => {
    if (reducedMotion() || !plain) return;
    const end = Number(value.replace(/[^\d]/g, '')), tail = value.replace(/[\d,]/g, ''), start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 1100), n = Math.round(end * (1 - (1 - k) ** 4));
      setShown(k === 1 ? value : n.toLocaleString('en-US') + tail);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, plain]);
  return shown === value ? <>{value}</> : <><span aria-hidden>{shown}</span><span className="sr">{value}</span></>;
}

const TABS = ['Story', 'What it does', 'Built with'] as const;

const Sign = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden><path d={d} /></svg>;
/** Each project's own material: SpySocial's card, Vero's print, What Helped's sheet. Styled per project in site.css. */
export default function Panel({ project: p, tab, setTab, next, full, onNext, onFull, onClose, onStart, part, held, pick }: { /** To the form. On large screens its button stands beside Close. */ onStart: () => void; /** Full screen. */ full: boolean; onClose: () => void; /** The part of a big project on show, and choosing another. */ part: number; held: boolean; pick: (n: number) => void; project: Project; tab: number; setTab: (i: number) => void; next: Project | null; onNext: () => void; onFull: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const tilt = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || reducedMotion()) return;
    const r = box.current!.getBoundingClientRect();
    box.current!.style.transform = `perspective(1200px) rotateX(${((e.clientY - r.top) / r.height - 0.5) * -3.5}deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 5}deg)`;
  };
  const keys = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.stopPropagation(); e.nativeEvent.stopImmediatePropagation();
    const i = (tab + step + 3) % 3; setTab(i);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  const list = FEATURES[p.id];
  const bodies = [<Story project={p} />, list ? full && isPhone() ? tab === 1 && <Tour id={p.id} /> : <ul className={`feats${held ? ' held' : ''}`}>{list.map((f, i) => <li key={f.name}><button aria-current={i === part ? 'true' : undefined} style={{ '--s': `${f.s ?? 4.8}s` } as React.CSSProperties} onClick={() => pick(i)}>{f.name}</button></li>)}</ul> : <ul className="does">{p.made!.map((m) => <li key={m}>{m}</li>)}</ul>, <ul className="stack">{p.stack.map(([n, use]) => <li key={n}><b>{n}</b>{use}</li>)}</ul>];
  return (
    <div className="details" data-p={p.id}>
      <div className="paper" ref={box} onPointerMove={tilt} onPointerLeave={() => { if (box.current) box.current.style.transform = ''; }}>
        <h2>{p.name}</h2>
        <p className="lead">{p.line}</p>
        {p.stats && <dl className="stats">{p.stats.map(([v, l]) => <div key={l}><dt>{l}</dt><dd><Count value={v} /></dd></div>)}</dl>}
        <div className="tabs" role="tablist" aria-label={`About ${p.name}`} onKeyDown={keys} style={{ '--t': tab } as React.CSSProperties}>
          {TABS.map((t, i) => <button key={t} role="tab" id={`t${i}`} aria-controls={`b${i}`} aria-selected={tab === i} tabIndex={tab === i ? 0 : -1} onClick={(e) => { setTab(i); /* After a mouse click the arrow keys go back to switching projects. */ if (e.detail) e.currentTarget.blur(); }}>{t}</button>)}
        </div>
        <div className="bodies">{bodies.map((b, i) => <div key={i} role="tabpanel" id={`b${i}`} aria-labelledby={`t${i}`} className={tab === i ? 'now' : ''}>{b}</div>)}</div>
        {p.story && !ADS && <Read id={p.id} to={p.story} />}
        {p.note && <p className="note">{p.note}</p>}
        <div className="actions">
          <a className="go" href={p.url} target="_blank" rel="noopener">Visit the site<Sign d="M7 17 17 7M8.500 7H17v8.500" /></a>
          {next ? <button onClick={onNext}><span><small>Next:</small> {next.name}</span><Sign d="m9 6 6 6-6 6" /></button> : full ? <button onClick={onClose}>Back</button> : <button onClick={onFull}>Full screen</button>}
          {full && <button className="cta" onClick={onStart}>{ADS ? <Book /> : 'Tell me your idea'}<Arrow /></button>}
        </div>
      </div>
    </div>
  );
}
