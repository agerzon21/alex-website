/**
 * The access list: which invites we ask a client for, which we got, and which we gave back at handoff (server/access.ts).
 * Shared by the server, the admin and the portal, so the how-to a client reads is the one Alex sees.
 * Never a password or a key: an invite is always enough, and `secretIn` refuses anything that looks like one.
 */

export type Service = 'github' | 'netlify' | 'vercel' | 'host' | 'domain' | 'apple' | 'google' | 'expo' | 'login' | 'other';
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
export interface AccessPage { lines: AdminLine[]; accounts: Accounts; handoff: Handoff | null; open: number; phase: string; /** The app's name in the invite steps (`appName`). */ name: string; /** What Alex typed for it; empty: from the project's name. */ app_name?: string }
export interface ClientAccess { projects: { id: number; name: string; kind: string; lines: AccessLine[]; handoff: Handoff | null }[] }

export const SERVICES: { key: Service; name: string; role: string; label: string }[] = [
  { key: 'github', name: 'Code on GitHub', role: 'Write', label: 'GitHub' },
  { key: 'netlify', name: 'Hosting on Netlify', role: 'Developer: previews and deploys', label: 'Netlify' },
  { key: 'vercel', name: 'Hosting on Vercel', role: 'Member: previews and deploys', label: 'Vercel' },
  { key: 'host', name: 'Hosting', role: 'Member: previews and deploys', label: 'Another host' },
  { key: 'domain', name: 'Web address (DNS)', role: 'DNS only', label: 'Domain or DNS' },
  { key: 'apple', name: 'App Store Connect', role: 'App Manager, this app only', label: 'Apple' },
  { key: 'google', name: 'Google Play Console', role: 'This app only: release and store page', label: 'Google Play' },
  { key: 'expo', name: 'Expo', role: 'Developer in the organization that builds the app', label: 'Expo' },
  // A login for the store reviewers is no invite: it goes through the login box (#send-login/<line>, secretbox.ts), locked on the client's device for Alex's key, and is never typed into a message.
  { key: 'login', name: 'Test login for the reviewers', role: 'A login sent locked, through Send us a login', label: 'Test login (login box)' },
  { key: 'other', name: 'Other services', role: 'An invite, or keys put in by the client', label: 'Other' },
];
export const serviceOf = (k: string) => SERVICES.find((s) => s.key === k) ?? SERVICES[SERVICES.length - 1];

/** One tap fills the list. A service that is already there isn't added twice. */
export const TEMPLATES: { key: 'site' | 'app'; name: string; hint: string; services: Service[] }[] = [
  { key: 'site', name: 'Existing website', hint: 'Code, hosting, web address, other services', services: ['github', 'host', 'domain', 'other'] },
  { key: 'app', name: 'App in the stores', hint: 'Apple and Google, this app only', services: ['apple', 'google'] },
];

export const NEVER = 'Never type a password or a key into a message. An invite is best. For an account that can\'t invite us, use "Send us a login" below: it is locked on your device first.';

/** The steps a client follows for one service. Our names come from Alex's settings; one that isn't known yet is asked for in Messages instead of guessed. */
/**
 * The app's name as the stores list it, for "Under Apps, choose QiQ Social only": the name Alex gave it, or the project's name without what a proposal adds to it
 * ("QiQ Social in the stores", "QiQ Social published"). The rehearsal of December 18, 2026 read the project's name there.
 */
export const appName = (p: { name: string; app_name?: string | null }) => p.app_name?.trim() || p.name.replace(/[\s,:–-]+(?:in the (?:app )?stores?|published|(?:in|on) (?:the )?(?:app store|google play)(?: and (?:on )?(?:the )?(?:app store|google play))?|for (?:iphone|ios|android)(?: and (?:iphone|ios|android))?)\s*$/i, '').trim() || p.name;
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
    case 'expo': return ['Sign in at expo.dev and open the organization that builds ' + it + '.', 'Go to Members, then Invite.', `Type ${email} and choose the role Developer.`, 'Send the invite.'];
    case 'login': return [`Make a test account in ${it} for the reviewers at Apple and Google. Not your own account.`, 'Press "Send the test login here, locked" below, and type its email and password there.', 'It is locked on your device before it leaves. Only Alex can open it, and it deletes itself after reading. Never type the password into Messages.'];
    default: return ['Make the account in your own name, so it stays yours.', `Then invite ${email} as a member, if the service has members.`, "If it only has keys, put them into your host's settings yourself. Never send a key by message."];
  }
}

/** A name for a secret, also inside a longer one (DB_PASSWORD, aws_secret_access_key) or in quotes ("api_key": ...), then : or = and what follows. Every repeat has a limit, so a long text can't keep the check busy. */
const named = (names: string, least: number) => new RegExp(`(?:^|[^A-Za-z])(?:${names})(?:[_-][A-Za-z0-9]{1,30}){0,4}["']?\\s{0,9}[:=]\\s{0,9}["']?[^\\s"']{${least}}`, 'i');
const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/, 'a private key'],
  [/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/, 'a Stripe key'],
  [/\bwhsec_[A-Za-z0-9+/=]{16,}/, 'a webhook secret'],
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/, 'a GitHub token'],
  [/\bglpat-[A-Za-z0-9_-]{16,}/, 'a GitLab token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\b(?:hooks\.slack\.com\/services|discord(?:app)?\.com\/api\/webhooks)\/[A-Za-z0-9_/-]{10,}/i, 'a webhook address'],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, 'an AWS key'],
  [/\bAIza[0-9A-Za-z_-]{30,}/, 'a Google API key'],
  [/\b(?:ya29\.[A-Za-z0-9_-]{20,}|GOCSPX-[A-Za-z0-9_-]{20,}|1\/\/0[A-Za-z0-9_-]{20,})/, 'a Google token'],
  [/\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/, 'a SendGrid key'],
  [/\b(?:shp(?:at|ss|ca|pa)_[a-fA-F0-9]{32}|sbp_[a-f0-9]{40}|key-[a-f0-9]{32})\b/, 'a token'],
  [/\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{6,}/, 'a Resend key'],
  [/\b(?:npm|nfp)_[A-Za-z0-9]{30,}/, 'a token'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, 'a sign-in token'],
  [/\b[a-z]{4}-[a-z]{4}-[a-z]{4}-[a-z]{4}\b/, 'an app-specific password'],
  [/[a-z][a-z0-9+.-]{0,30}:\/\/[^\s/:@]{0,200}:[^\s/@]{3,200}@/i, 'an address with a password in it'],
  [named('pass(?:word|wd|code|phrase)?|pwd|pw', 4), 'a password'],
  // "The password is stored in Bitwarden" is fine; "the password is Summer2026!" isn't.
  [/\b(?:password|passwd|passcode|passphrase)\s+is\s+["']?(?=[^\s"']*[^\sA-Za-z"'.,;])[^\s"']{4,}/i, 'a password'],
  [named('api[\\s_-]?key|secret|token|access[\\s_-]?key|client[\\s_-]?secret|private[\\s_-]?key|auth', 8), 'a key or a token'],
];
/** Cyrillic and Greek letters that look like Latin ones. */
const PAIRS = 'аaеeоoрpсcхxуyѕsіiјjԁdһhӏlАAВBЕEКKМMНHОOРPСCТTХXЅSІIЈJοoαaνvρpΑAΒBΕEΖZΗHΙIΚKΜMΝNΟOΡPΤTΥYΧX', LOOK: Record<string, string> = {};
for (let i = 0; i < PAIRS.length; i += 2) LOOK[PAIRS[i]] = PAIRS[i + 1];
/** The text as it reads: wide letters made narrow, invisible characters taken out, look-alike letters made Latin. */
const plain = (s: string) => s.normalize('NFKC').replace(/[\p{Cf}͏ᅟᅠㅤﾠ]/gu, '').replace(/[Ͱ-ӿ]/g, (c) => LOOK[c] ?? c);
/** What base64 hides, when it is readable text. */
function unpacked(s: string): string[] {
  const out: string[] = [];
  for (const m of s.match(/[A-Za-z0-9+/_-]{16,}={0,2}/g) ?? []) {
    try {
      const b = m.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''), t = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
      if ([...t].filter((c) => c >= ' ' && c <= '~').length >= t.length * 0.9) out.push(t);
    } catch { /* not base64 */ }
  }
  return out;
}
/**
 * What in a text looks like a password or a key, or null. A long run of letters and digits in both cases counts too,
 * unless it is part of a web address, an email or a path; a commit hash (lowercase hex) doesn't. Base64 is read as well.
 */
export function secretIn(raw: string): string | null {
  if (!raw) return null;
  const text = plain(raw);
  for (const t of [text, ...unpacked(text)]) for (const [re, what] of PATTERNS) if (re.test(t)) return what;
  for (const w of text.split(/\s+/)) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(w) || w.includes('@')) continue;
    const t = w.replace(/^[^A-Za-z0-9]+/, '').replace(/[^A-Za-z0-9=]+$/, ''), slash = t.includes('/');
    // A path has slashes too: one with a slash counts only at the length of a 30-byte key, and never one that starts like a path.
    if (slash && (/^[/~.]/.test(w) || t.length < 40)) continue;
    if (t.length >= 32 && /^[A-Za-z0-9_+=/-]+$/.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t) && /\d/.test(t)) return 'a key or a token';
  }
  return null;
}
/** After "password:", what reads like one: letters with digits or signs, a case change inside a word, or four digits and more after a full password word. Never a price, a time, a path or dots. */
function pwLike(raw: string, full: boolean): boolean {
  const v = raw.replace(/[.,;)]+$/, '');
  if (/^[/~.$]/.test(v) || /^(.)\1*$/u.test(v) || /^\d{1,2}(?::\d\d)?(?:am|pm)/i.test(v)) return false;
  const letter = /[A-Za-z]/.test(v), other = /[^A-Za-z]/.test(v);
  if (letter && other) return v.length >= (full ? 4 : 6);
  return full && (/^\d{4,}$/.test(v) || (v.length >= 6 && /[a-z][A-Z]/.test(v)));
}
/** "password:", "pass =", "DB_PASSWORD:" and the like, with what follows. */
const LABELLED = /(^|[^A-Za-z])(pass(?:word|wd|code|phrase)?|pwd|pw)((?:[_-][A-Za-z0-9]{1,30}){0,4}["']?\s{0,9}[:=]\s{0,9}["']?)([^\s"']{1,200})/gi;
/**
 * For what a client types (Messages, a step, a change, a review): `secretIn`, made for ordinary words. Alex's access list keeps the strict `secretIn`.
 * A web address is left out (Zoom's pwd=, a picture's token=, a-blog-post-like-this, a link they send), unless a password sits in the address itself.
 * Words joined by hyphens count as Apple's app-specific password only alone, with a group without a vowel or a password named near it. After "password:" or "pass:" only what reads
 * like a password counts, so "Day pass: free", "Password: optional" and "Forgot password: link under the button" are fine, and "Pass: Hunter22!" isn't (the walk after G-101, December 19, 2026).
 */
export function typedSecret(raw: string): string | null {
  if (!raw || !raw.trim()) return null;
  const text = plain(raw);
  if (/[a-z][a-z0-9+.-]{0,30}:\/\/[^\s/:@]{0,200}:[^\s/@]{3,200}@/i.test(text)) return 'an address with a password in it';
  const named = /password|passcode|apple|app.?specific|icloud/i.test(text);
  const bare = text
    .replace(/\b(?:[a-z][a-z0-9+.-]{1,30}:\/\/|www\.)[^\s<>"'`]+/gi, ' ')
    .replace(/[\w-]{19,}/g, (m) => (!/[a-z]{4}(?:-[a-z]{4}){3}/.test(m) || (/^[a-z]{4}(?:-[a-z]{4}){3}$/.test(m) && (named || m.split('-').some((g) => !/[aeiouy]/.test(g)))) ? m : ' ')) // Whole words, so a long text is read once.
    .replace(LABELLED, (all, pre: string, name: string, mid: string, v: string) => (pwLike(v, name.length > 4 || /^pwd$/i.test(name)) ? all : `${pre}${name}${mid.replace(/[:=]/, ' ')}${v}`));
  return secretIn(bare);
}
export const SECRET_REFUSED = (what: string) => `That looks like ${what}, so it wasn't saved. Passwords and keys never go into gerz.dev: ask for an invite instead, and let the client put keys into their host's settings themselves.`;

/** How a line stands, from its dates. */
export const stateOf = (l: { sent_on: string | null; got_on: string | null; removed_on: string | null }): AccessState => (l.removed_on ? 'removed' : l.got_on ? 'got' : l.sent_on ? 'sent' : 'asked');
/** Ready for the handoff: given back, or there is a reason why it stays. */
export const settled = (l: { removed_on: string | null; why: string }) => !!l.removed_on || !!l.why.trim();
