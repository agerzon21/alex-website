import { JUDGE } from '../shared/parts';
import { PHASES, type PortalHome, type PortalMessage, type PortalRequest, type Proposal } from '../shared/platform';
import { day, daysTo, recall } from './api';

export type Proj = PortalHome['projects'][number];
export type StepT = Proj['steps'][number];
export type Deliv = Proj['deliverables'][number];
export type Pay = Proj['payments'][number];

/** For a greeting. Something too long to be a first name is left out. */
export const first = (name: string | null) => { const n = name?.trim().split(/\s+/)[0] ?? ''; return n.length > 24 ? '' : n; };
/** What the thing is called in a sentence: "Your website is live." */
export const thing = (p: Proj | null) => (p?.kind === 'app' ? 'app' : p?.kind === 'other' ? 'project' : 'website');
export const at = (p: Proj) => PHASES.findIndex((x) => x.key === p.phase);
/** When Alex answers. While Alex is away, the promise of a day would not be true. */
export const soon = (home: PortalHome) => (home.back ? `when I'm back, on ${day(home.back)}` : 'within a day');
export const isLive = (p: Proj | null) => p?.phase === 'live';

/** The things only the client can do, most pressing first. The first one is the big one on the home page. Payments come last when they can't be paid here. */
export type Turn = { key: string; project: Proj | null; due: string | null } & ({ kind: 'offer'; offer: Proposal } | { kind: 'step'; step: StepT } | { kind: 'deliverable'; item: Deliv } | { kind: 'payment'; pay: Pay } | { kind: 'answer'; request: PortalRequest; text: string; asks: boolean } | { kind: 'message'; message: PortalMessage; asks: boolean });
export const late = (o: Proposal) => !!o.valid_until && daysTo(o.valid_until) < 0;
/** Alex asks something, as far as a program can tell. */
const asks = (s: string) => /\?(\s|$)/.test(s);
/** What was seen is remembered per device. On a new one everything looks unread, so only what is recent counts as news, or it would bury a payment that is due. */
const recent = (t: string) => daysTo(t) > -14;
/** What Alex said last about a change, as long as the client hasn't seen it, or owes an answer to a question. */
export function said(r: PortalRequest): { text: string; asks: boolean } | null {
  const n = r.notes.filter((x) => x.who !== 'system').at(-1), q = !!n && n.who !== 'client' && asks(n.text) && (isOpen(r) || (r.status === 'answered' && recent(n.created_at)));
  return n && n.who !== 'client' && (q || (recent(n.created_at) && newNotes(r))) ? { text: n.text, asks: q } : null;
}
export function turns(home: PortalHome, p: Proj | null): Turn[] {
  const t: (Turn & { rank: number })[] = [];
  for (const o of home.proposals) if (o.status === 'sent' && !late(o) && (o.project_id === null || o.project_id === p?.id || !home.projects.some((x) => x.id === o.project_id))) t.push({ key: `o${o.id}`, kind: 'offer', offer: o, project: p, due: o.valid_until, rank: -1000 });
  const m = home.messages.at(-1), open = !!m && asks(m.text);
  if (m?.from === 'alex' && recent(m.created_at) && (open || newMessages(home))) t.push({ key: `m${m.id}`, kind: 'message', message: m, asks: open, project: p, due: null, rank: open ? 1 : 70 }); // News that asks nothing never stands before something they have to do.
  if (p) {
    for (const r of p.requests) { const n = said(r); if (n) t.push({ key: `r${r.id}`, kind: 'answer', request: r, ...n, project: p, due: null, rank: 0 }); }
    // A step waits in the plan until what comes before it is done, unless it is due soon: nobody can judge a design that isn't there yet.
    const mine = p.steps.findIndex((s) => s.who === 'me' && !s.done_at);
    const on = p.phase !== 'ended' && p.phase !== 'paused', shown = p.deliverables.some((d) => d.status === 'ready' && d.kind !== 'guide'); // Saying what they think is done with the thing itself, so it isn't asked twice.
    for (const [i, s] of p.steps.entries()) if (on && s.who === 'client' && !s.done_at && !(shown && JUDGE.test(s.title)) && (mine < 0 || i < mine || (s.due_on && daysTo(s.due_on) <= 7))) t.push({ key: `s${s.id}`, kind: 'step', step: s, project: p, due: s.due_on, rank: s.due_on ? daysTo(s.due_on) : 60 });
    for (const d of p.deliverables) if (on && d.status === 'ready') t.push({ key: `d${d.id}`, kind: 'deliverable', item: d, project: p, due: null, rank: 3 });
    for (const x of p.payments) if (!x.paid_on && x.due_on && daysTo(x.due_on) <= 7) t.push({ key: `p${x.id}`, kind: 'payment', pay: x, project: p, due: x.due_on, rank: (home.cards ? 0 : 1000) + daysTo(x.due_on) });
  }
  return t.sort((a, b) => a.rank - b.rank);
}
/** A step that asks for pictures or files gets the upload button first. */
export const wantsFile = (s: StepT) => { const t = `${s.title} ${s.detail}`; return !/\b(check|look at|choose|pick|approve|try)\b/i.test(s.title) && (/\b(photos?|pictures?|logos?|files?|scans?|pdfs?)\b/i.test(t) || /\b(send|share|upload)\b.*\b(texts?|menus?|documents?|lists?)\b/i.test(t)); };

export const STATUS: Record<PortalRequest['status'], { name: string; step: number; text: string }> = {
  new: { name: 'Received', step: 0, text: "It's with me." },
  working: { name: 'Being worked on', step: 1, text: "I'm on it." },
  ready: { name: 'Being checked', step: 2, text: "It's done, and I'm checking it before it goes live." },
  live: { name: 'Live', step: 3, text: "It's done, and everybody can see it." },
  answered: { name: 'Answered', step: -1, text: 'My answer is below.' },
  declined: { name: 'Not possible', step: -1, text: "I can't do this one. The reason is below." },
};
export const TRACK = (['new', 'working', 'ready', 'live'] as const).map((k) => STATUS[k].name);
export const isOpen = (r: PortalRequest) => ['new', 'working', 'ready'].includes(r.status);

/** A picture sent with a change is saved in the project's files; the request names it on its last line. */
const PIC = '\n\nPictures: ';
export const withPictures = (body: string, names: string[]) => (names.length ? `${body}${PIC}${names.join(' | ')}` : body);
export const splitPictures = (body: string): [string, string[]] => { const i = body.lastIndexOf(PIC.trimStart()); return i < 0 ? [body, []] : [body.slice(0, i).trimEnd(), body.slice(i + PIC.trimStart().length).split(' | ').map((s) => s.trim()).filter(Boolean)]; };
/** The first sentence without "Hi Alex, please", short enough for a list. */
export const titleOf = (body: string) => {
  const all = body.trim(), bare = all.replace(/^(hi|hello|hey|dear|good (morning|afternoon|evening))( there| alex)?\s*([,.!:]|\n)\s*/i, '').replace(/^please,?\s+/i, '') || all;
  const line = bare.split('\n')[0], s = (line.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? line).trim(), t = s[0].toUpperCase() + s.slice(1);
  return t.length <= 80 ? t.replace(/([^.])\.$/, '$1') : `${t.slice(0, 77).replace(/\s+\S*$/, '')}...`;
};

/** What Alex wrote since this device last looked. */
export const newMessages = (home: PortalHome) => { const seen = Number(recall('seen')) || 0; return home.messages.filter((m) => m.from === 'alex' && m.id > seen).length; };
export const newNotes = (r: PortalRequest) => { const seen = Number(recall(`seen:r${r.id}`)) || 0; return r.notes.some((n) => n.who !== 'client' && n.who !== 'system' && n.id > seen); };
