/**
 * The access list: which invites we ask a client for, which we got, and which we gave back at handoff (server/access.ts).
 * Shared by the server, the admin and the portal, so the how-to a client reads is the one Alex sees.
 * Never a password or a key: an invite is always enough, and `secretIn` refuses anything that looks like one.
 */

export type Service = 'github' | 'netlify' | 'vercel' | 'host' | 'domain' | 'apple' | 'google' | 'other';
export type AccessState = 'asked' | 'sent' | 'got' | 'removed';
/** Our own account names, as Alex keeps them under Access settings. Empty: not known yet. */
export interface Accounts { email: string; github: string; apple: string; google: string }
export const ACCOUNTS: Accounts = { email: 'alex@gerz.dev', github: '', apple: '', google: '' };

export interface AccessLine {
  id: number; service: Service; name: string; role: string; state: AccessState;
  asked_on: string; sent_on: string | null; got_on: string | null; removed_on: string | null;
  /** Why it stays after the handoff. The client sees it. */ why: string;
  /** The steps the client reads. */ how: string[];
}
/** Alex's side has a little more: a private note, and their own words for the steps if the usual ones don't fit. */
export interface AdminLine extends AccessLine { note: string; step: string }
export interface Handoff { done_on: string; checklist: string }
export interface AccessPage { lines: AdminLine[]; accounts: Accounts; handoff: Handoff | null; open: number; phase: string; name: string }
export interface ClientAccess { projects: { id: number; name: string; kind: string; lines: AccessLine[]; handoff: Handoff | null }[] }

export const SERVICES: { key: Service; name: string; role: string; label: string }[] = [
  { key: 'github', name: 'Code on GitHub', role: 'Write', label: 'GitHub' },
  { key: 'netlify', name: 'Hosting on Netlify', role: 'Developer: previews and deploys', label: 'Netlify' },
  { key: 'vercel', name: 'Hosting on Vercel', role: 'Member: previews and deploys', label: 'Vercel' },
  { key: 'host', name: 'Hosting', role: 'Member: previews and deploys', label: 'Another host' },
  { key: 'domain', name: 'Web address (DNS)', role: 'DNS only', label: 'Domain or DNS' },
  { key: 'apple', name: 'App Store Connect', role: 'App Manager, this app only', label: 'Apple' },
  { key: 'google', name: 'Google Play Console', role: 'This app only: release and store page', label: 'Google Play' },
  { key: 'other', name: 'Other services', role: 'An invite, or keys put in by the client', label: 'Other' },
];
export const serviceOf = (k: string) => SERVICES.find((s) => s.key === k) ?? SERVICES[SERVICES.length - 1];

/** One tap fills the list. A service that is already there isn't added twice. */
export const TEMPLATES: { key: 'site' | 'app'; name: string; hint: string; services: Service[] }[] = [
  { key: 'site', name: 'Existing website', hint: 'Code, hosting, web address, other services', services: ['github', 'host', 'domain', 'other'] },
  { key: 'app', name: 'App in the stores', hint: 'Apple and Google, this app only', services: ['apple', 'google'] },
];

export const NEVER = 'Never send a password or a key, here or anywhere. An invite is all we need, and you can take it back any time.';

/** The steps a client follows for one service. Our names come from Alex's settings; one that isn't known yet is asked for in Messages instead of guessed. */
export function howTo(service: Service, a: Accounts, app: string): string[] {
  const email = a.email || ACCOUNTS.email, apple = a.apple || email, google = a.google || email, it = app.trim() || 'your app';
  const gh = a.github ? `type ${a.github} and choose it` : 'type the GitHub name Alex sends you in Messages';
  switch (service) {
    case 'github': return ['Open your repository on github.com.', 'Go to Settings, then Collaborators (on some accounts: Collaborators and teams).', `Press Add people, ${gh}.`, 'If it asks for a role, choose Write. Then send the invite.'];
    case 'netlify': return ['Sign in at app.netlify.com and open your team.', 'Go to Members, then Invite members.', `Type ${email}. If it asks for a role, choose Developer.`, 'Send the invite.'];
    case 'vercel': return ['Sign in at vercel.com and open your team.', 'Go to Settings, then Members.', `Type ${email}, choose the role Member, then press Invite.`, "If Vercel says your plan can't add members, write that in Messages. There is another way."];
    case 'host': return ['Sign in where your website is hosted.', 'Look for Team, Members or Users.', `Invite ${email}, with the right to deploy, not to pay.`, 'Not sure which company hosts it? Say so in Messages.'];
    case 'domain': return ['Sign in where you bought your web address (for example GoDaddy, Namecheap, Squarespace or Cloudflare).', 'Look for Delegate access, Share access or Members.', `Invite ${email}, for DNS only where it asks.`, 'Nothing is moved or bought. Only the records that point your address to the site change.'];
    case 'apple': return ['Sign in at appstoreconnect.apple.com.', 'Open Users and Access, then press +.', `Type ${apple} and choose the role App Manager.`, 'Tick Access to Certificates, Identifiers & Profiles.', `Under Apps, choose ${it} only. Then press Invite.`];
    case 'google': return ['Sign in at play.google.com/console.', 'Open Users and permissions, then Invite new users.', `Type ${google}.`, `Under App permissions, add ${it} only, and tick Release to production, Release apps to testing tracks, Manage store presence and View app information.`, 'Press Invite user.'];
    default: return ['Make the account in your own name, so it stays yours.', `Then invite ${email} as a member, if the service has members.`, "If it only has keys, put them into your host's settings yourself. Never send a key by message."];
  }
}

const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/, 'a Stripe key'],
  [/\bwhsec_[A-Za-z0-9+/=]{16,}/, 'a webhook secret'],
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/, 'a GitHub token'],
  [/\bglpat-[A-Za-z0-9_-]{16,}/, 'a GitLab token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS key'],
  [/\bAIza[0-9A-Za-z_-]{30,}/, 'a Google API key'],
  [/\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{6,}/, 'a Resend key'],
  [/\b(?:npm|nfp)_[A-Za-z0-9]{30,}/, 'a token'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, 'a sign-in token'],
  [/\b[a-z]{4}-[a-z]{4}-[a-z]{4}-[a-z]{4}\b/, 'an app-specific password'],
  [/[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]{3,}@/i, 'an address with a password in it'],
  [/\b(?:pass(?:word|wd|code|phrase)?|pwd|pw)\b\s*[:=]\s*["']?[^\s"']{4,}/i, 'a password'],
  // "The password is stored in Bitwarden" is fine; "the password is Summer2026!" isn't.
  [/\b(?:password|passwd|passcode|passphrase)\s+is\s+["']?(?=[^\s"']*[^\sA-Za-z"'.,;])[^\s"']{4,}/i, 'a password'],
  [/\b(?:api[\s_-]?key|secret|token|access[\s_-]?key|client[\s_-]?secret|private[\s_-]?key|auth)\b\s*[:=]\s*["']?[^\s"']{8,}/i, 'a key or a token'],
];
/**
 * What in a text looks like a password or a key, or null. A long run of letters and digits in both cases counts too,
 * unless it is part of a web address; a commit hash (lowercase hex) doesn't.
 */
export function secretIn(text: string): string | null {
  if (!text) return null;
  for (const [re, what] of PATTERNS) if (re.test(text)) return what;
  for (const w of text.split(/\s+/)) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(w) || /[/@]/.test(w)) continue;
    const t = w.replace(/^["'(<[]+|["')>\].,;:!?]+$/g, '');
    if (t.length >= 32 && /^[A-Za-z0-9_+=-]+$/.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t) && /\d/.test(t)) return 'a key or a token';
  }
  return null;
}
export const SECRET_REFUSED = (what: string) => `That looks like ${what}, so it wasn't saved. Passwords and keys never go into gerz.dev: ask for an invite instead, and let the client put keys into their host's settings themselves.`;

/** How a line stands, from its dates. */
export const stateOf = (l: { sent_on: string | null; got_on: string | null; removed_on: string | null }): AccessState => (l.removed_on ? 'removed' : l.got_on ? 'got' : l.sent_on ? 'sent' : 'asked');
/** Ready for the handoff: given back, or there is a reason why it stays. */
export const settled = (l: { removed_on: string | null; why: string }) => !!l.removed_on || !!l.why.trim();
