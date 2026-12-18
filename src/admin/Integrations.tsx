import type { CSSProperties } from 'react';
import './integrations.css';
import { useData } from './store';
import { since } from './time';
import { Bones, Icon, Loading, Seg, Trouble } from './ui';
import { go } from './where';

/**
 * Every connection gerz.dev uses, one card each: whether it is set up, when it last did its job, how often in 30 days, and an open finding of the daily check.
 * The server says only yes and no, times and counts (server/connections.ts). The words, the links and the names of the settings are here, and none of them is a secret.
 */
export interface Conn { key: string; on: boolean; part: boolean; last?: string | null; out?: string | null; n?: number; failed?: number; problem: { key: string; bad: boolean; since: string | null } | null; [more: string]: unknown }
export interface Conns { at: string; needs: number; items: Conn[] }
export const CONNECTIONS = 'admin/connections';

type State = 'ok' | 'bad' | 'look' | 'off' | 'unknown';
/** The Vercel page with the settings of this project, without knowing the team's name (Vercel asks which one, once). */
const VERCEL = (rest = '') => `https://vercel.com/d?to=${encodeURIComponent(`/[team]/[project]${rest}`)}`, SETTINGS = VERCEL('/settings/environment-variables');
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const ago = (iso?: string | null) => (iso ? since(iso) : null);

interface Def {
  name: string; by?: string; icon: string; tint: string; does: string;
  /** What the card says about use, beside "set up or not". */
  facts: (c: Conn) => [string, string][];
  /** The settings it needs in Vercel. Names only. */
  env?: string[];
  /** Instead of Vercel: where to turn it on. */
  fix?: [string, string];
  open?: [string, string];
  /** A word for a state that isn't the usual "Connected". */
  word?: (c: Conn) => string | null;
  /** Something worth saying that isn't a finding. */
  note?: (c: Conn) => string | null;
}
const used = (label: string, c: Conn, none: string): [string, string] => [label, ago(c.last) ?? none];
const month = (c: Conn, one: string, more?: string): [string, string] => ['Last 30 days', many(c.n ?? 0, one, more)];

const DEFS: Record<string, Def> = {
  site: { name: 'Website form', by: 'gerz.dev', icon: 'form', tint: '#f39a1d', does: 'Ideas people send on the site land in your inbox.', facts: (c) => [used('Last idea', c, 'None yet'), month(c, 'idea')], open: ['Open the site', 'https://www.gerz.dev/'] },
  email_in: { name: 'Email in', by: 'ImprovMX', icon: 'inbox', tint: '#12909d', does: 'Email to alex@gerz.dev comes into this inbox and your Gmail.', env: ['INBOX_TOKEN'], facts: (c) => [used('Last email in', c, 'None yet'), month(c, 'email')], open: ['Open ImprovMX', 'https://app.improvmx.com/'] },
  email_out: {
    name: 'Email out', by: 'Resend', icon: 'send', tint: '#131722', does: 'Sends your replies, proposals, sign-in codes and notices.', env: ['RESEND_API_KEY'],
    facts: (c) => [used('Last sent', c, 'Nothing yet'), month(c, 'email')], open: ['Open sent emails', 'https://resend.com/emails'],
    note: (c) => (c.on && c.failed ? `${many(c.failed, 'email')} didn't arrive in 30 days.` : c.on && !c.reports ? 'Delivery reports are off: add RESEND_WEBHOOK_SECRET in Vercel to see what bounced.' : null),
  },
  whatsapp: {
    name: 'WhatsApp', by: 'Meta', icon: 'wa', tint: '#1c9c4f', does: 'WhatsApp messages come into the inbox, and you answer from here.', env: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_WEBHOOK_VERIFY_TOKEN'],
    facts: (c) => [used('Last message in', c, 'None yet'), ['Last reply', ago(c.out) ?? 'None yet'], month(c, 'message')], open: ['Open WhatsApp Manager', 'https://business.facebook.com/latest/whatsapp_manager'],
    note: (c) => (c.failed ? `${many(c.failed, 'reply', 'replies')} didn't go through in 30 days.` : null),
  },
  instagram: {
    name: 'Instagram', by: 'Meta', icon: 'insta', tint: '#d6246e', does: 'Direct messages to @gerz.dev come into the inbox, and you answer from here.', env: ['INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_APP_SECRET', 'INSTAGRAM_WEBHOOK_VERIFY_TOKEN'],
    facts: (c) => [used('Last message in', c, 'None yet'), ['Last reply', ago(c.out) ?? 'None yet'], month(c, 'message')], open: ['Open Meta Business', 'https://business.facebook.com/'],
    note: (c) => (c.failed ? `${many(c.failed, 'reply', 'replies')} didn't go through in 30 days.` : null),
  },
  ads_script: { name: 'Ads report', by: 'Google Ads', icon: 'ad', tint: '#1a73e8', does: 'Every hour Google sends clicks and costs here, and wakes the site check.', env: ['ADS_TOKEN'], facts: (c) => [used('Last report', c, 'None yet'), month(c, 'click')], open: ['Open the scripts', 'https://ads.google.com/aw/bulk/scripts'] },
  ads_conversions: {
    name: 'Conversions', by: 'Google Ads', icon: 'target', tint: '#1a73e8', does: 'Tells Google which clicks became real inquiries, so the ads find more people like them.', fix: ['Turn it on under Visitors', '#visitors'],
    facts: (c) => [['Google last fetched', ago(c.last) ?? 'Not yet'], ['Last 30 days', many(c.n ?? 0, 'ad click with an idea', 'ad clicks with an idea')]], open: ['Open conversions', 'https://ads.google.com/aw/conversions'],
  },
  ads_leads: {
    name: 'Lead forms', by: 'Google Ads', icon: 'clients', tint: '#1a73e8', does: 'People who fill in the form inside an ad arrive here as ideas.', env: ['GOOGLE_LEAD_KEY'],
    facts: (c) => [used('Last lead', c, 'None yet'), month(c, 'lead')], open: ['Open Google Ads', 'https://ads.google.com/aw/overview'],
    note: (c) => (c.on && !c.last && !c.tested ? 'Press "Send test data" on the lead form in Google Ads once, to see that it arrives.' : null),
  },
  stripe: {
    name: 'Card payments', by: 'Stripe', icon: 'card', tint: '#635bff', does: 'Clients pay proposals and monthly care by card.', env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    facts: (c) => [used('Last word from Stripe', c, 'None yet'), month(c, 'message')], open: ['Open payments', 'https://dashboard.stripe.com/payments'],
    word: (c) => (c.on && !c.live ? 'Test mode' : c.part ? 'Set up wrong' : null), note: (c) => (c.on && !c.live ? 'No real money moves yet.' : null),
  },
  openai: { name: 'Assistant', by: 'OpenAI', icon: 'spark', tint: '#0f8a6a', does: 'Writes drafts, sorts new messages and answers in your voice.', env: ['OPENAI_API_KEY'], facts: (c) => [used('Last used', c, 'Not yet'), month(c, 'time')], open: ['Open usage', 'https://platform.openai.com/usage'] },
  push: {
    name: 'Notifications', by: 'Web Push', icon: 'bell', tint: '#f0a000', does: 'Tells your phone and laptop the moment something comes in.', env: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
    facts: (c) => [['Devices', many(Number(c.devices) || 0, 'device')], ['Last sent', ago(c.last) ?? 'Nothing yet']], open: ['Open Notifications', '#notifications'],
    note: (c) => (c.on && !c.devices ? 'No device gets them yet. Turn them on in Notifications, on each device.' : c.failed ? `${many(Number(c.failed), 'device')} didn't take the last one.` : null),
  },
  database: {
    name: 'Database', by: 'Neon', icon: 'db', tint: '#00a37a', does: 'Keeps clients, messages, proposals and payments.', facts: (c) => [['Where', c.hosted ? 'Neon, in Vercel' : 'This computer'], ['Last full download', ago(c.last) ?? 'Never']], open: ['Open Storage', VERCEL('/stores')],
    note: (c) => (!c.last || Date.now() - Date.parse(c.last) > 35 * 864e5 ? 'Download everything once a month, on the Assistant page, so you have your own copy.' : null),
  },
  github: {
    name: 'Changes', by: 'GitHub', icon: 'code', tint: '#24292f', does: 'Small changes clients ask for are made and published there.', env: ['WORKER_REPO', 'WORKER_TOKEN'],
    facts: (c) => [used('Last run', c, 'None yet'), month(c, 'run')], open: ['Open the code', 'https://github.com/agerzon21/alex-website'],
    note: (c) => (c.failed ? `${many(c.failed, 'run')} failed in 30 days.` : null),
  },
  vercel: { name: 'Hosting', by: 'Vercel', icon: 'cloud', tint: '#0b0e17', does: 'Puts the site and this admin online, and runs the site check.', facts: (c) => [['Last site check', ago(c.last) ?? 'Not yet']], open: ['Open the project', VERCEL()], word: (c) => (c.on ? null : 'Not on Vercel'), note: (c) => (c.on ? null : 'This copy runs on another computer, so it can\'t tell.') },
  domain: { name: 'Web address', by: 'Namecheap', icon: 'globe', tint: '#de5833', does: 'Holds gerz.dev. It renews once a year.', facts: () => [], open: ['Open the domains', 'https://ap.www.namecheap.com/domains/list/'], word: () => 'Can\'t check', note: () => 'The site can\'t see the renewal date. The daily check warns before the certificate ends.' },
};
const GROUPS: [string, string[]][] = [['Where people reach you', ['site', 'email_in', 'email_out', 'whatsapp', 'instagram']], ['Google Ads', ['ads_script', 'ads_conversions', 'ads_leads']], ['Payments', ['stripe']], ['What runs it all', ['openai', 'push', 'database', 'github', 'vercel', 'domain']]];

/** A finding of the daily check, in a few words. What to do is on Today. */
const PROBLEM: Record<string, string> = {
  form: 'Ideas from the form can\'t be saved', 'errors.form': 'The form failed for visitors', 'errors.page': 'The page stopped working in some browsers',
  incoming: 'No email has come in for a while', email: 'No email goes out', notice: 'Emails to you don\'t arrive', limit: 'Close to the daily email limit', 'limit.account': 'Close to Resend\'s daily limit',
  lost: 'An email from you didn\'t arrive', 'lost.spam': 'An email was marked as spam', 'lost.confirmations': 'New ideas got no confirmation',
  whatsapp: 'WhatsApp stopped working here', 'whatsapp.key': 'Its key ends soon', instagram: 'Instagram stopped working here', 'instagram.key': 'Its key didn\'t renew', 'instagram.ends': 'Its key ends soon',
  hourly: 'Google\'s script stopped coming', payments: 'Card payments aren\'t booked', 'payments.keys': 'Clients can\'t pay by card', assistant: 'The assistant doesn\'t answer', budget: 'Most of this month\'s budget is used',
  database: 'The database has a problem', 'database.tables': 'The database is missing something', 'database.room': 'The database is getting full', requests: 'A change for a client got stuck',
  site: 'A page doesn\'t open', 'site.version': 'A page shows the wrong version', 'site.certificate': 'The certificate ends soon', errors: 'Something on the server keeps failing',
};
const problemText = (k: string) => PROBLEM[k] ?? PROBLEM[k.split('.')[0]] ?? 'The daily check found something';

export const stateOf = (c: Conn): State => (c.problem ? (c.problem.bad ? 'bad' : 'look') : c.part ? 'look' : c.key === 'domain' ? 'unknown' : c.key === 'vercel' && !c.on ? 'unknown' : c.on ? 'ok' : 'off');
const WORD: Record<State, string> = { ok: 'Connected', bad: 'Failing', look: 'Needs a look', off: 'Not set up', unknown: 'Can\'t check' };
/** For More: how many want Alex. The same rule as the server's `needs`. */
export const needsOf = (d?: Conns) => d?.items.filter((c) => stateOf(c) === 'bad' || stateOf(c) === 'look').length ?? 0;

const out = (href: string) => (href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' });
function Card({ c }: { c: Conn }) {
  const d = DEFS[c.key]; if (!d) return null;
  const s = stateOf(c), word = (s === 'ok' || s === 'unknown' || (s === 'look' && c.part && !c.problem) ? d.word?.(c) : null) ?? (s === 'look' && c.part && !c.problem ? 'Half set up' : WORD[s]), note = d.note?.(c);
  const unset = !c.on && s !== 'unknown', fix: [string, string] | null = d.fix ?? (d.env ? ['Add it in Vercel', SETTINGS] : null), facts = c.on || c.last ? d.facts(c) : [];
  return <li className={`ig-card ${s}`} id={`ig-${c.key}`} tabIndex={-1}>
    <div className="ig-top">
      <span className="ig-mark" style={{ '--c': d.tint } as CSSProperties}><Icon n={d.icon} s={22} /></span>
      <div className="ig-name"><h3>{d.name}</h3>{d.by && <small>{d.by}</small>}</div>
      <p className={`ig-state ${s}`}><i aria-hidden />{word}</p>
    </div>
    <p className="ig-does">{d.does}</p>
    {facts.length > 0 && <dl className="ig-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    {c.problem && <p className={`ig-problem${c.problem.bad ? '' : ' mild'}`}><Icon n="alert" s={18} /><span><b>{problemText(c.problem.key)}</b>{c.problem.since && <>, noticed {since(c.problem.since)}</>}. <a className="txt" href="#today">What to do</a></span></p>}
    {(unset || c.part) && <p className="ig-fix">{c.part ? 'Some of its settings are missing' : 'Not set up yet'}{d.env && !d.fix ? <>: it needs {d.env.map((e, i) => <span key={e}>{i ? (i === d.env!.length - 1 ? ' and ' : ', ') : ''}<code>{e}</code></span>)} in Vercel.</> : '.'}</p>}
    {!c.problem && !unset && note && <p className="ig-note">{note}</p>}
    <footer>{d.open && <a className="btn small" href={d.open[1]} {...out(d.open[1])}>{d.open[0]}{!d.open[1].startsWith('#') && <><span className="hush">, opens in a new tab</span><Icon n="out" s={16} /></>}</a>}{(unset || c.part) && fix && <a className="txt" href={fix[1]} {...out(fix[1])}>{fix[0]}</a>}</footer>
  </li>;
}

const Switch = () => <Seg className="cs-switch" label="Show" value="integrations" items={[['costs', 'Costs'], ['integrations', 'Integrations']]} set={(v) => go(v)} />;
export default function Integrations() {
  const { data, fail, again } = useData<Conns>(CONNECTIONS, 60_000);
  const head = <header className="head"><div><h1>Integrations</h1><p className="lead">Everything gerz.dev is connected to, what each does for you, and when it last did it.</p></div><Switch /></header>;
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head}<Bones n={6} h={170} /></Loading>;
  const all = data.items.filter((c) => DEFS[c.key]), by = (s: State[]) => all.filter((c) => s.includes(stateOf(c))), need = by(['bad', 'look']), on = by(['ok']), off = by(['off']);
  const jump = (k: string) => { const e = document.getElementById(`ig-${k}`); e?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); e?.focus({ preventScroll: true }); };
  return <main className="pg ig">{head}
    <div className="ig-sum">
      <p className="ig-counts"><span className="ok"><i aria-hidden />{many(on.length, 'connected', 'connected')}</span>{need.length > 0 && <span className="bad"><i aria-hidden />{need.length} {need.length === 1 ? 'needs' : 'need'} you</span>}{off.length > 0 && <span className="off"><i aria-hidden />{off.length} not set up</span>}</p>
      {need.length > 0 && <ul className="ig-needs">{need.map((c) => <li key={c.key}><button onClick={() => jump(c.key)}><span className={`ig-dot ${stateOf(c)}`} aria-hidden /><span className="ig-nw"><b>{DEFS[c.key].name}</b><span>{c.problem ? problemText(c.problem.key) : 'Some of its settings are missing'}</span></span><Icon n="right" s={18} /></button></li>)}</ul>}
    </div>
    {GROUPS.map(([title, keys]) => { const l = keys.map((k) => all.find((c) => c.key === k)).filter((c): c is Conn => !!c); return l.length ? <section key={title} className="ig-group" aria-labelledby={`ig-g-${title}`}><h2 id={`ig-g-${title}`}>{title}</h2><ul className="ig-cards">{l.map((c) => <Card key={c.key} c={c} />)}</ul></section> : null; })}
    <p className="soft ig-foot">Nothing secret is shown here: only whether a setting is there, never what it says. What each costs is under <a className="txt" href="#costs">Costs</a>.</p>
  </main>;
}
