import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flat } from '../shared/markup';
import './inbox.css';
import { ago, api, STAGES, subjectOf } from './api';
import { drop, note, peek } from './store';
import Thread from './Thread';
import { chatName, CHATS } from '../shared/chats';
import type { Channel } from '../shared/channels';
import { called, first } from './Add';
import { campaign } from './journey';
import { Bones, Select } from './ui';
import { KIND_NAMES, KINDS, ORIGIN_NAMES, ORIGINS, type Kind } from '../shared/inbox';
import { Chan } from './chan';

type Any = any;
const one = (s: string) => s.replace(/\s+/g, ' ').trim();
/** The subject of a new idea is its own beginning, so it isn't shown twice. */
const twice = (t: Any) => t.direction !== 'out' && /^Your idea: /.test(t.subject ?? '') && one(t.last ?? '').startsWith(one(t.subject.slice(11)));
/** The assistant wrote an answer as soon as they wrote: it waits in the reply box, never sent by itself. */
const drafted = (t: Any) => !!t.drafted && t.direction === 'in';
/** Where somebody found Alex, in a few quiet words (server/channels.ts cameFrom): the ad and its campaign, the site, or how they wrote. */
const WAYS: Record<Channel, string> = { 'google-ads': 'Google ad', 'youtube-ads': 'YouTube ad', 'instagram-ads': 'Instagram ad', 'facebook-ads': 'Facebook ad', 'microsoft-ads': 'Microsoft ad', 'reddit-ads': 'Reddit ad', 'other-ads': 'Ad', google: 'Google search', youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', sites: 'Another site', projects: 'Your projects', mail: 'Your email', direct: '', email: '', whatsapp: '', 'instagram-dm': '', hand: '', unknown: '' };
const way = (w: { channel: Channel; detail: string | null }) => { const d = w.detail && w.detail !== 'Search' ? campaign(w.detail).replace(/, unclear which$/, '') : ''; return ['sites', 'projects'].includes(w.channel) ? d || WAYS[w.channel] : [WAYS[w.channel], d].filter(Boolean).join(' · '); };
const BY: Record<string, string> = { portal: 'Client portal', care: 'Care' }; // An email and the form say so by their sign.
const cameFrom = (t: Any) => { const w = (t.came ?? []).map(way).filter(Boolean).join(', then '); return w || (chatName(t.channel) ? '' : BY[t.channel] ?? ''); };
const FOLDERS = [['inbox', 'Inbox'], ['done', 'Done'], ['junk', 'Unrelated']] as const;
/** The dropdown "From", kept on this device. */
const FROM = 'gerz-inbox-from', kept = () => { try { const v = localStorage.getItem(FROM) ?? ''; return ORIGINS.includes(v) ? v : ''; } catch { return ''; } };
const keep = (v: string) => { try { if (v) localStorage.setItem(FROM, v); else localStorage.removeItem(FROM); } catch { /* A private window keeps nothing. */ } };
/** A small red number at the top right of a tab, as on an app's icon. Nothing at 0. */
const Badge = ({ n, what, quiet }: { n: number; what: string; /** Gray: nothing there asks for Alex first (Unrelated). */ quiet?: boolean }) => (n > 0 ? <b className={`ib-badge ib-b${n > 99 ? 3 : String(n).length}${quiet ? ' ib-gray' : ''}`} aria-label={`, ${n} ${what}`}>{n > 99 ? '99+' : n}</b> : null);
const kindOf = (t: Any): Kind => (t.kind && t.kind !== 'inbox' ? t.kind : 'spam');

/** #inbox/spam opens Unrelated, Spam: Today links there when the assistant moved something (Today.tsx). */
const SPAM = '#inbox/spam', toSpam = () => location.hash === SPAM;

export default function Inbox({ ready, unread }: { ready: Any; unread: (n: number) => void; say?: (t: Any) => void }) {
  const [from, setFrom] = useState(() => (toSpam() ? '' : kept())), [kind, setKind] = useState(() => (toSpam() ? 'spam' : '')), [counts, setCounts] = useState<Record<string, number>>({});
  const [folder, setFolder] = useState(() => (toSpam() ? 'junk' : 'inbox')), [find, setFind] = useState(''), [list, setList] = useState<Any[] | null>(() => (kept() || toSpam() ? null : peek<{ threads: Any[] }>('admin/threads?folder=inbox&find=')?.threads ?? null)), [fail, setFail] = useState(''), [most, setMost] = useState(100), [more, setMore] = useState(false);
  const [open, setOpen] = useState<number | null>(() => Number(location.hash.slice(1)) || null);
  const load = useCallback(() => api(`admin/threads?folder=${folder}&find=${encodeURIComponent(find)}${from ? `&from=${from}` : ''}${folder === 'junk' && kind ? `&kind=${kind}` : ''}${most > 100 ? `&most=${most}` : ''}`).then((r) => { setList(r.threads); setMore(r.more); setCounts(r.counts ?? { inbox: r.unread, junk: r.junk }); unread(r.unread); setFail(''); }, (e) => setFail(e.message)), [folder, find, from, kind, most, unread]);
  useEffect(() => { const t = setTimeout(load, find ? 250 : 0), look = () => { if (!document.hidden) load(); }, every = setInterval(look, 30_000); document.addEventListener('visibilitychange', look); /* Read on the phone meanwhile. */ return () => { clearTimeout(t); clearInterval(every); document.removeEventListener('visibilitychange', look); }; }, [load, find]);
  useEffect(() => { const on = () => { if (toSpam()) { setFolder('junk'); setKind('spam'); setFind(''); setFrom(''); setMost(100); } if (!location.hash.startsWith('#prices')) setOpen(Number(location.hash.slice(1)) || null); }; /* The price list lies over the conversation. */ addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  // Back in the list, the focus is on the conversation they come from.
  const read = useRef(open); useEffect(() => { if (!open) document.getElementById(`talk${read.current}`)?.focus({ preventScroll: true }); read.current = open; }, [open]);
  // Back in the list on a phone, it stands where it stood: the list only hides behind the conversation, and the place is kept in case the page lost it.
  const spot = useRef(0), go = (id: number | null) => { if (id) { if (!open) spot.current = scrollY; location.hash = String(id); } else location.hash = 'inbox'; };
  useLayoutEffect(() => { if (!open && spot.current && Math.abs(scrollY - spot.current) > 2) scrollTo(0, spot.current); }, [open]);
  /** After an answer: who has waited longest, one tap away. */
  const told = useRef(0); useEffect(() => { drop(told.current); }, [open]); // It would cover Send in the next one.
  const sent = (who: string) => { const w = folder === 'inbox' && !find ? list?.filter((t) => t.direction === 'in' && Number(t.id) !== open).sort((a, b) => +new Date(a.last_at) - +new Date(b.last_at))[0] : undefined; told.current = note(`Sent to ${who}`, w ? { go: { text: `Next: ${first(w)}`, to: `#${w.id}` } } : {}); };
  // Fills whatever room the admin's frame leaves. On a phone it also needs to know how much its top and bottom bars cover.
  const root = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false);
  useLayoutEffect(() => { const fit = () => { const e = root.current; if (!e) return;
    const bar = (s: string) => { const b = document.querySelector<HTMLElement>(s); return b && /fixed|sticky/.test(getComputedStyle(b).position) ? b.offsetHeight : 0; };
    let kept = 0; for (let a = e.parentElement; a; a = a.parentElement) kept += parseFloat(getComputedStyle(a).paddingBottom) || 0;
    const px = { top: e.getBoundingClientRect().top + scrollY, bar: bar('.phonetop'), foot: Math.max(0, bar('.tabs') - kept) };
    for (const [k, v] of Object.entries(px)) e.style.setProperty(`--ib-${k}`, `${Math.round(v)}px`);
    setWide(e.clientWidth >= 1180 && innerHeight > 500);
  }; // On a phone a conversation fills the whole screen, over the tabs, and while typing what the keyboard leaves free, so the answer stays in view. With the keyboard open the bottom needs no room for the home bar.
  const vv = visualViewport, keys = () => { const e = root.current; if (!e || !vv) return; e.style.setProperty('--ib-vh', `${Math.round(vv.height)}px`); e.style.setProperty('--ib-vt', `${Math.round(vv.offsetTop)}px`); e.classList.toggle('ib-keys', innerHeight - vv.height >= 120); };
  fit(); keys(); const w = new ResizeObserver(fit); w.observe(root.current!); addEventListener('resize', fit); vv?.addEventListener('resize', keys); vv?.addEventListener('scroll', keys); return () => { w.disconnect(); removeEventListener('resize', fit); vv?.removeEventListener('resize', keys); vv?.removeEventListener('scroll', keys); }; }, []);
  const said = Object.entries(CHATS).filter(([k]) => ready[k]).map(([, l]) => `, ${l} messages`).join('');
  return (
    <div ref={root} className="ib-room"><div className={`ib${open ? ' ib-reading' : ''}`}>
      <section className="ib-list" aria-label="Conversations">
        <div className="ib-find"><input type="search" value={find} onChange={(e) => { setFind(e.target.value); setMost(100); }} placeholder="Search names, emails, words" aria-label="Search" />
          <div className="ib-folders">{FOLDERS.map(([k, l]) => <button key={k} aria-pressed={folder === k && !find} onClick={() => { setFolder(k); setFind(''); setMost(100); }}><span>{l}<Badge n={counts[k] ?? 0} what={k === 'junk' ? 'new' : 'unread'} quiet={k === 'junk'} /></span></button>)}</div>
          <div className="ib-sort"><span className="ib-sort-from"><span aria-hidden>From</span><Select className="select inline" label="Where it came from" value={from} set={(v) => { setFrom(v); keep(v); setMost(100); }} items={[{ v: '', label: 'All' }, ...ORIGINS.map((o) => ({ v: o, label: ORIGIN_NAMES[o as keyof typeof ORIGIN_NAMES] }))]} /></span>
            {folder === 'junk' && !find && <span><span aria-hidden>Kind</span><Select className="select inline" label="Which kind of unrelated" value={kind} set={(v) => { setKind(v); setMost(100); }} items={[{ v: '', label: `All${counts.junk ? ` (${counts.junk})` : ''}` }, ...KINDS.map((k) => ({ v: k, label: `${KIND_NAMES[k]}${counts[k] ? ` (${counts[k]})` : ''}` }))]} /></span>}</div></div>
        {fail && <p className="ib-warn" role="alert">{fail}</p>}
        {!list && !fail && <Bones n={6} h={64} style={{ padding: 16 }} />}
        {list?.length === 0 && <p className="ib-empty">{find ? 'Nothing matches that.' : from ? `Nothing from ${ORIGIN_NAMES[from as keyof typeof ORIGIN_NAMES]} here.` : folder === 'inbox' ? `All answered. New emails${said} and ideas from the site land here.` : folder === 'junk' ? 'Nothing here. Spam, personal mail, codes and notices land here, never a client.' : 'Nothing here.'}</p>}
        <ul>{list?.map((t) => { const lost = t.direction === 'out' && /failed|bounced/.test(t.status), came = cameFrom(t); return <li key={t.id}><button id={`talk${t.id}`} className={`${t.unread ? 'ib-unread ' : ''}${open === Number(t.id) ? 'ib-now' : ''}`} aria-current={open === Number(t.id) || undefined} onClick={() => go(Number(t.id))}>
          <b className="ib-name"><Chan of={t.channel} /><span>{called(t)}</span></b><time>{ago(t.last_at)}</time>{!chatName(t.channel) && !twice(t) && <span className="ib-subject">{subjectOf(t.subject)}</span>}<span className={`ib-last${lost ? ' ib-bad' : ''}${twice(t) ? ' ib-two' : ''}`}>{lost ? "Didn't arrive: " : t.direction === 'out' ? 'You: ' : ''}{t.last == null ? <i>No messages yet</i> : t.direction === 'out' ? flat(t.last) : t.last}</span>{t.folder === 'junk' ? <span className="ib-stage">{KIND_NAMES[kindOf(t)]}</span> : <span className={`ib-stage ib-${t.stage}`}>{STAGES.find(([k]) => k === t.stage)![1]}</span>}{(came || (drafted(t) && t.folder !== 'junk')) && <small className="ib-from">{drafted(t) && t.folder !== 'junk' && <em className="ib-drafted">Draft ready</em>}{came}</small>}</button></li>; })}{more && <li key="more"><button onClick={() => setMost(most + 200)}>Show more</button></li>}</ul>
      </section>
      {open ? <Thread key={open} id={open} back={() => go(null)} changed={load} sent={sent} ready={ready} wide={wide} stamp={list?.find((t) => Number(t.id) === open)?.last_at} /> : <section className="ib-thread ib-none"><p>Choose a conversation</p></section>}
    </div></div>
  );
}
