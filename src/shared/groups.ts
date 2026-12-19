import type { Kind, Proposal } from './platform.js';

/**
 * One proposal for more than one project (gap G3 in CLIENT-PLAYBOOK.md): each part can name the project it belongs to (`group`).
 * A part without a name belongs to the proposal's own project, which is named after the proposal. So a proposal whose parts name nothing,
 * or all the same thing, is one project, exactly as before. A yes makes one project per group. The money stays one set for the whole
 * proposal: one price, one plan of payments, and all of it on the first project, which the others name ("Paid with proposal G-123").
 * The server, the admin and the client's page all read the groups through `groupsOf`.
 */
type Item = Proposal['items'][number];
export interface Group { name: string; items: Item[]; /** Where its parts stand among all the parts. */ at: number[]; /** The proposal's own group, named after the whole proposal. */ own: boolean }
/** The most projects one proposal can make. */
export const MOST_GROUPS = 6;
/**
 * The name a part was given, as it is stored: one line, at most 120 characters. Empty: the proposal's own project.
 * It becomes a project's name, in emails and on pages, so control characters (a NUL can't even be stored), direction overrides that turn the text around
 * and invisible spaces go. Letters of every script stay, and so does the joiner inside emoji.
 */
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g;
export const groupName = (s: unknown) => (typeof s === 'string' ? [...s.normalize('NFC').replace(HIDDEN, '').replace(/\s+/g, ' ').trim()].slice(0, 120).join('').replace(/[\uD800-\uDBFF]$/, '').trim() : '');

/** Two names are one group when they read the same, also in other capitals. */
const key = (s: string | undefined) => groupName(s).toLowerCase();
/** The groups, the proposal's own first, then the others in the order their first part stands. Always at least one. */
export function groupsOf(o: Pick<Proposal, 'title' | 'items'>): Group[] {
  const own = key(o.title), out = new Map<string, Group>([['', { name: o.title, items: [], at: [], own: true }]]);
  o.items.forEach((x, i) => {
    const k = key(x.group) === own ? '' : key(x.group);
    if (!out.has(k)) out.set(k, { name: groupName(x.group), items: [], at: [], own: false });
    const g = out.get(k)!; g.items.push(x); g.at.push(i);
  });
  const all = [...out.values()], first = all[0];
  // Every part names a project: the first of those takes the proposal's place, and a proposal whose parts all name one project is one project.
  return first.items.length || all.length === 1 ? all : all.slice(1);
}
/**
 * When the second payment is due, in words: "when it goes live", or, with several projects, which one does: the first, which holds the payments and whose launch dates them
 * (platform.ts `launched`). An app's review can come weeks after the site (the rehearsal of December 18, 2026).
 */
export const whenLive = (o: Pick<Proposal, 'title' | 'items'>) => { const gs = groupsOf(o); return gs.length > 1 ? `when ${gs[0].name} goes live` : 'when it goes live'; };
/** More than one project. Only then do the groups change anything. */
export const isSplit = (o: Pick<Proposal, 'title' | 'items'>) => groupsOf(o).length > 1;

const KINDS: [RegExp, Kind][] = [[/\bapps?\b/, 'app'], [/\b(book|order|pay|portal|shop|member)/, 'business'], [/\b(site|website|page|google)/, 'website']];
/**
 * What kind of project a group makes, from its name and its parts. The proposal's own group, named after the whole proposal, is read from its parts only:
 * "a new site, and the app in the stores" names both. `packs` maps the names of the packages to their kinds (tax.ts), so a package is what it is.
 */
export function groupKind(g: Group, packs: Record<string, Kind>): Kind {
  const pack = g.items.map((x) => packs[x.text]).find(Boolean), s = `${g.own ? '' : g.name} ${g.items.map((x) => `${x.text} ${x.detail}`).join(' ')}`.toLowerCase();
  return pack ?? KINDS.find(([r]) => r.test(s))?.[1] ?? 'other';
}

/** Words that say nothing about which project a step belongs to. */
const PLAIN = new Set('the and for with your you our its own new from into both all app apps site website store stores page pages one two that this then them they their what when will can has have are was get gets made make makes part parts project projects proposal work done live test'.split(' '));
const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+(?:[.'’-][\p{L}\p{N}]+)*/gu) ?? []).filter((w) => w.length >= 3 && !PLAIN.has(w)));
/**
 * Which project each step of "How it goes" goes to, by its title. A step names a group when it has a word of that group's name that no other group's name has.
 * It goes to that project only when it names that one group and no other; everything else stays with the first project, as before.
 * The proposal's own group is named after the whole proposal, so its name says nothing here.
 */
export function stepGroups(titles: string[], groups: Group[]): number[] {
  const named = groups.map((g) => (g.own ? new Set<string>() : words(g.name)));
  const own = named.map((w, i) => new Set([...w].filter((x) => !named.some((v, k) => k !== i && v.has(x)))));
  return titles.map((t) => { const w = words(t), hit = own.map((o, i) => ([...o].some((x) => w.has(x)) ? i : -1)).filter((i) => i >= 0); return hit.length === 1 ? hit[0] : 0; });
}
