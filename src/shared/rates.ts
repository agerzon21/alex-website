import { PACKAGES, RUNS, type Package } from '../site/pricing.js';
import { paysIn, type Thing } from './after.js';
import { EXTRAS, extrasOf, linesOf, PAGES, weeksFor, type Extra, type Pack } from './scope.js';

/**
 * The price list for a call: every package and every extra part, in the order one talks about them, and their sum. For Alex only, like scope.ts.
 * It holds no price and no promise of its own. They come from pricing.ts, scope.ts, after.ts and call.ts.
 */
export const LIST: [Pack, Package][] = [['website', PACKAGES[0]], ['runs', RUNS], ['brain', PACKAGES[1]], ['app', PACKAGES[2]]];
/** What the ads talk about comes first. A part that is in no group stands at the end, so none can be forgotten. */
const GROUPS: [string, string[]][] = [
  ['Messages and the assistant', ['inbox', 'drafts', 'helper']],
  ['Bookings and payments', ['booking', 'contracts', 'pay', 'classes', 'packs', 'gifts', 'sms', 'calendar', 'shop', 'digital']],
  ['Signing in', ['room', 'accounts', 'desk', 'admin']],
  ['Between people', ['live', 'posts', 'ratings', 'rewards']],
  ['On the phone', ['push', 'offline', 'ipad']],
  ['Pages and words', ['pages', 'texts', 'language', 'moved', 'import']],
  ['Lists, maps and numbers', ['tidy', 'map', 'chart', 'visits']],
];
export function groupsOf(pack: Pack): [string, Extra[]][] {
  const all = extrasOf(pack), known = GROUPS.flatMap(([, keys]) => keys);
  return [...GROUPS.map(([name, keys]): [string, Extra[]] => [name, keys.flatMap((k) => all.filter((x) => x.key === k))]), ['Also', all.filter((x) => !known.includes(x.key))] as [string, Extra[]]].filter(([, l]) => l.length > 0);
}

/** What somebody wants: a package, parts of it, and how many pages more than the ones in the price. */
export interface Want { pack: Pack; keys: string[]; more: number }
/** The same sum that a proposal comes to. Parts that don't exist in the package don't count. */
export function quote({ pack, keys, more }: Want) {
  const of = LIST.find(([k]) => k === pack)![1], lines = linesOf(pack, keys, PAGES + more), total = of.from + lines.sum;
  const thing: Thing = { app: pack === 'app', pays: pack === 'runs' || paysIn(lines.paid.map((x) => x.name).join('\n')) };
  return { of, ...lines, total, start: Math.round(total / 2), weeks: weeksFor(pack, lines.sum), thing };
}

/** The address of the list: #prices, or #prices/runs/inbox,drafts,pages3 with something chosen already. */
export const linkTo = (pack?: Pack, keys: string[] = [], more = 0) => ['#prices', ...(pack ? [pack] : []), ...(pack && (keys.length || more) ? [[...keys.filter((k) => k !== 'pages'), ...(more ? [`pages${more}`] : [])].join()] : [])].join('/');
export function wanted([pack, parts = '']: string[]): Want {
  const l = parts.split(',');
  return { pack: LIST.find(([k]) => k === pack)?.[0] ?? 'runs', keys: l.filter((k) => k !== 'pages' && EXTRAS.some((x) => x.key === k)), more: Math.min(MOST, Number(l.find((k) => /^pages\d+$/.test(k))?.slice(5)) || 0) };
}
export const MOST = 34;
