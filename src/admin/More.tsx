import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import './more.css';
import { useData } from './store';
import { Icon, Pop, usePop } from './ui';
import type { Page } from './where';

/**
 * More, on a phone: everything that isn't in the four tabs, in groups like the settings of a phone, each with a colored icon and a line under its name.
 * Live words where they help: what waits under Requests, and on Integrations how many connections need Alex (admin/connections, server/connections.ts). Who is signed in, and Sign out, at the bottom.
 */
interface Row { v: Page; label: string; icon: string; tint: string; sub: string; count?: number; bad?: boolean }
const SUB: Partial<Record<Page, [string, string, string]>> = {
  requests: ['requests', '#5a50d0', 'Changes clients asked for'], reviews: ['chat', '#d9822b', 'What clients wrote, before it shows'], prices: ['prices', '#f39a1d', 'Your prices, for calls and proposals'],
  money: ['money', '#2b9b5c', 'What came in, and what is owed'], costs: ['costs', '#12909d', 'What running the site costs'], visitors: ['visitors', '#1b84dd', 'Who came, and from where'],
  assistant: ['guide', '#8a5cf6', 'What it knows, and how you write'], notifications: ['bell', '#e5484d', 'On your phone and laptop'], integrations: ['plug', '#3f4757', 'Email, WhatsApp, Instagram, Stripe and more'],
  names: ['mail', '#0f7b6c', 'Your names for clients\' invites'],
};
const GROUPS: [string, Page[]][] = [['Work', ['requests', 'reviews', 'prices']], ['Business', ['money', 'costs', 'visitors']], ['Settings', ['assistant', 'notifications', 'integrations', 'names']]];

export function More({ pages, page, on, waiting, fresh = 0, email, signOut }: { pages: [Page, string][]; page: Page; on: boolean; waiting: number; /** New reviews (Reviews.tsx). */ fresh?: number; email: string; signOut: () => void }) {
  const pop = usePop(), needs = useData<{ needs: number }>('admin/connections', 300_000).data?.needs ?? 0;
  const row = (v: Page): Row | null => { const p = pages.find(([k]) => k === v), s = SUB[v]; if (!p || !s) return null; return { v, label: p[1], icon: s[0], tint: s[1], sub: v === 'integrations' && needs ? (needs === 1 ? 'Something needs you' : `${needs} things need you`) : s[2], count: v === 'requests' ? waiting : v === 'reviews' ? fresh : v === 'integrations' ? needs : 0, bad: v === 'integrations' }; };
  const groups = GROUPS.map(([t, l]) => [t, l.map(row).filter((r): r is Row => !!r)] as const).filter(([, l]) => l.length);
  const label = ['More', waiting && `${waiting} waiting for you`, needs && `${needs === 1 ? 'a connection needs' : `${needs} connections need`} you`].filter(Boolean).join(', ');
  return <>
    <button type="button" ref={pop.at} className={`tabmore${on ? ' on' : ''}`} aria-label={label} title="More" aria-haspopup="dialog" aria-expanded={pop.open} onClick={pop.toggle}>
      <span className="tabicon"><Icon n="more" s={23} />{waiting ? <b className="n" aria-hidden>{waiting}</b> : needs ? <i className="mo-alert" aria-hidden /> : null}</span>More
    </button>
    {/* Outside the dark tab bar, so it takes none of its colors. */}
    {pop.open && createPortal(<Pop pop={pop} label="More" className="mo">
      <header className="mo-head"><h2>More</h2><button type="button" className="ico" aria-label="Close" onClick={pop.close}><Icon n="x" /></button></header>
      <nav aria-label="More pages">{groups.map(([title, l]) => <section key={title} className="mo-group"><h3>{title}</h3><ul>{l.map((r) => <li key={r.v}>
        <a href={`#${r.v}`} aria-current={page === r.v ? 'page' : undefined} onClick={pop.close}>
          <span className="mo-icon" style={{ '--c': r.tint } as CSSProperties}><Icon n={r.icon} s={19} /></span>
          <span className="mo-words"><b>{r.label}</b><small className={r.bad && r.count ? 'mo-bad' : ''}>{r.sub}</small></span>
          {r.count ? <b className={`mo-count${r.bad ? ' bad' : ''}`} aria-label={r.bad ? `${r.count} need you` : r.v === 'reviews' ? `${r.count} new` : `${r.count} waiting for you`}>{r.count}</b> : null}
          <Icon n="right" s={18} />
        </a></li>)}</ul></section>)}</nav>
      <div className="mo-me">
        <span className="mo-avatar" aria-hidden>{(email || 'A')[0].toUpperCase()}</span>
        <span className="mo-words"><small>Signed in as</small><b>{email || 'You'}</b></span>
        <button type="button" className="btn small" onClick={() => { pop.close(); signOut(); }}><Icon n="exit" s={18} />Sign out<span className="hush"> on this device</span></button>
      </div>
    </Pop>, document.body)}
  </>;
}
