import { useEffect, useState, type ReactNode } from 'react';
import type { Agreement as Text } from '../shared/platform';
import { ApiError, call, day } from './api';
import { Dots, Top, usePortal } from './ui';

const bold = (s: string): ReactNode[] => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
/** The few marks the agreement is written with: headings, lists, bold words and paragraphs. */
const Paper = ({ text }: { text: string }) => <div className="words paper">{text.split(/\n{2,}/).map((s, i) => {
  const l = s.trim().split('\n');
  if (/^#{1,3} /.test(l[0])) return <div key={i}><h2>{l[0].replace(/^#+ /, '')}</h2>{l.length > 1 && <p>{bold(l.slice(1).join(' '))}</p>}</div>;
  return l.every((x) => /^[-*] /.test(x)) ? <ul key={i}>{l.map((x, j) => <li key={j}>{bold(x.slice(2))}</li>)}</ul> : <p key={i}>{bold(l.join(' '))}</p>;
})}</div>;

/** One exact version. Its address keeps leading to the same words, also after a newer one is published. */
export default function Agreement({ id }: { id: number }) {
  const { home } = usePortal(), [a, setA] = useState<Text | null>(null), [err, setErr] = useState('');
  useEffect(() => { let on = true; call<Text>(`agreement/${id}`).then((x) => on && setA(x), (e: ApiError) => on && setErr(e.message)); return () => { on = false; }; }, [id]);
  const o = home.proposals.find((x) => x.agreement === id) ?? home.proposals.find((x) => x.status === 'sent'), yes = o?.agreement === id;
  return <>
    <Top back={o ? [`#proposal/${o.id}`, yes ? 'Your proposal' : 'Back to the proposal'] : ['#', 'Home']} title="Our agreement" sub={a ? `Version ${a.id}, from ${day(a.created_at)}.${yes && o.answered_at ? ` You accepted it on ${day(o.answered_at)}.` : ''}` : undefined} />
    <article className="wide body narrow">{a ? <><Paper text={a.text.replace(/^# .+\n+/, '')} /><p className="soft meta">A word you don't understand, or something you'd like to change? <a href="#messages">Ask me before you accept</a>.</p><button className="link faint" onClick={() => print()}>Print or save as PDF</button></> : err ? <p className="err" role="alert">{err}</p> : <p role="status"><Dots /></p>}</article>
  </>;
}
