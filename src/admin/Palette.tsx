import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { CalEvent, Person, Project, Request } from '../shared/platform';
import { api } from './api';
import { called, openAdd } from './Add';
import { useData } from './store';
import { addDays, dayOf, nameDay, today } from './time';
import { Icon, STAGE_DOT } from './ui';
import { eventHome, go } from './where';

interface Hit { key: string; group: string; title: string; sub?: string; icon: string; dot?: string; run: () => void }
/** Command K: finds clients, projects, requests, dates and conversations, and starts new things. */
export default function Palette({ close, pages, signOut }: { close: () => void; pages: [string, string, string][]; signOut: () => void }) {
  const el = useRef<HTMLDialogElement>(null), list = useRef<HTMLUListElement>(null), [q, setQ] = useState(''), [at, setAt] = useState(0), [mail, setMail] = useState<any[]>([]);
  const people = useData<{ people: Person[] }>('admin/people').data?.people, projects = useData<{ projects: Project[] }>('admin/projects').data?.projects, requests = useData<{ requests: Request[] }>('admin/requests').data?.requests, events = useData<{ events: CalEvent[] }>(`admin/events?from=${addDays(today(), -30)}&to=${addDays(today(), 120)}`).data?.events;
  useLayoutEffect(() => { const d = el.current!; d.showModal(); return () => d.close(); }, []);
  const find = q.trim();
  useEffect(() => { setMail([]); if (find.length < 2) return; let on = true; const t = setTimeout(() => api(`admin/threads?find=${encodeURIComponent(find)}`).then((r) => { if (on) setMail(r.threads); }, () => {}), 180); return () => { on = false; clearTimeout(t); }; }, [find]);
  const hits = useMemo<Hit[]>(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean), ok = (...s: (string | null | undefined)[]) => { const t = s.join(' ').toLowerCase(); return words.every((w) => t.includes(w)); }, to = (h: string) => () => go(h);
    const actions: Hit[] = ([['client', 'New client'], ['event', 'New event'], ['project', 'New project']] as const).map(([what, title]) => ({ key: what, group: 'Add', title, icon: 'plus', run: () => openAdd({ what }) }));
    const open: Hit[] = pages.map(([k, title, icon]) => ({ key: k, group: 'Go to', title, icon, run: to(k) })).concat({ key: 'out', group: 'Go to', title: 'Sign out', icon: 'exit', run: signOut });
    if (!words.length) return [...actions, ...open];
    return [
      ...(people ?? []).filter((p) => ok(p.name, p.email, p.company, p.phone, p.note, p.source)).slice(0, 6).map((p) => ({ key: `c${p.id}`, group: 'Clients', title: called(p), sub: p.company ?? (p.name ? p.email ?? undefined : undefined), icon: 'clients', dot: STAGE_DOT[p.stage], run: to(`client/${p.id}`) })),
      ...(projects ?? []).filter((p) => ok(p.name, p.summary, p.url, p.kind)).slice(0, 5).map((p) => ({ key: `p${p.id}`, group: 'Projects', title: p.name, sub: p.summary, icon: 'guide', run: to(`project/${p.id}`) })),
      ...(requests ?? []).filter((r) => ok(r.title, r.body, r.person, r.project)).slice(0, 5).map((r) => ({ key: `r${r.id}`, group: 'Requests', title: r.title, sub: `${r.person}, ${r.project}`, icon: 'requests', run: to(`requests/${r.id}`) })),
      ...(events ?? []).filter((e) => ok(e.title, e.person, e.note)).slice(0, 5).map((e) => ({ key: `e${e.from}${e.id}`, group: 'Dates', title: e.title, sub: nameDay(dayOf(e.starts_at)), icon: 'calendar', run: to(e.from ? eventHome(e).slice(1) : `calendar/event/${e.id}`) })),
      ...mail.slice(0, 6).map((t) => ({ key: `t${t.id}`, group: 'Conversations', title: t.name || t.email, sub: t.subject, icon: 'inbox', run: to(String(t.id)) })),
      ...[...actions, ...open].filter((h) => ok(h.title)),
    ];
  }, [find, people, projects, requests, events, mail, pages, signOut]);
  useEffect(() => setAt(0), [find]);
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const run = (h?: Hit) => { if (h) { close(); h.run(); } };
  const keys = (e: KeyboardEvent) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => (a + 1) % Math.max(1, hits.length)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => (a - 1 + hits.length) % Math.max(1, hits.length)); } else if (e.key === 'Enter') { e.preventDefault(); run(hits[at]); } };
  return (
    <dialog ref={el} className="palette" aria-label="Search" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === el.current) close(); }}>
      <div className="palettebody"><div className="palettefind"><Icon n="search" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keys} placeholder="Search everything" aria-label="Search everything" role="combobox" aria-expanded aria-controls="hits" aria-activedescendant={hits[at] ? `hit-${hits[at].key}` : undefined} autoComplete="off" spellCheck={false} /><button className="ico" aria-label="Close" onClick={close}><Icon n="x" s={18} /></button></div>
        <ul id="hits" ref={list} role="listbox" aria-label="Results">{hits.map((h, i) => <li key={h.key} role="presentation">{h.group !== hits[i - 1]?.group && <p role="presentation">{h.group}</p>}<div id={`hit-${h.key}`} role="option" aria-selected={i === at} onPointerMove={() => i !== at && setAt(i)} onClick={() => run(h)}>{h.dot ? <i className={`dot ${h.dot}`} /> : <Icon n={h.icon} s={18} />}<b>{h.title}</b>{h.sub && <span>{h.sub}</span>}</div></li>)}</ul>
        {hits.length === 0 && <p className="none">Nothing matches “{find}”.</p>}</div>
    </dialog>
  );
}
