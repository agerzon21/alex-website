import { addDays, dayOf, local, moment } from './time';

/** Reads the times an email suggested back out of its words, so it also works when Alex changed them, and in an email the assistant wrote in Spanish or Russian. */
const day = (d: string, lang: string) => { const t = new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { month: 'long', day: 'numeric', timeZone: 'UTC' }); return lang === 'en-US' ? t.replace(/^(\w{3})(\w*)/, '$1(?:$2)?') : t; };
const CLOCK = String.raw`(\d{1,2})(?::([0-5]\d))?\s*(a\.?\s*m\b|p\.?\s*m\b|утра|дня|вечера|de la (?:mañana|tarde|noche))?`;
function minutes(h: string, m?: string, part?: string): number | null {
  if (!m && !part) return null; // "December 22, 3 pages" is no time.
  let n = Number(h); if (n > 23) return null;
  if (part ? /^(p|дня|вечера|de la [tn])/i.test(part) && n < 12 : n >= 1 && n <= 7) n += 12; else if (part && /^(a|утра|de la m)/i.test(part) && n === 12) n = 0;
  return n * 60 + Number(m ?? 0);
}
export function timesIn(text: string, sent: string): string[] {
  const out: string[] = [], from = dayOf(sent);
  for (let n = 0; n <= 45; n++) {
    const d = addDays(from, n);
    for (const lang of ['en-US', 'es', 'ru']) for (const m of text.matchAll(new RegExp(`(?:^|[^\\d])${day(d, lang)}(?!\\d)(?:st|nd|rd|th)?(?:,? ${d.slice(0, 4)})?[^\\d\\n]{1,20}?${CLOCK}`, 'giu'))) { const min = minutes(m[1], m[2], m[3]), t = min === null ? '' : moment(d, min); if (t && !out.includes(t)) out.push(t); }
  }
  return out.sort();
}
/** A time of day in their answer, such as "7pm" or "at 6". */
const clockIn = (s: string) => { const m = s.match(/(\d{1,2})(?::([0-5]\d))?\s*(a\.?\s*m\b|p\.?\s*m\b)/i) ?? s.match(/\b(\d{1,2}):([0-5]\d)/) ?? s.match(/\bat (\d{1,2})\b/i); return m ? minutes(m[1], m[2] ?? '00', m[3]) : null; };

interface Mail { direction: string; body?: string | null; robot?: boolean; status?: string; created_at: string }
/** The times Alex offered in his latest email that are still ahead, whether they answered or not: the one they chose first, when it is clear. For "Plan a call". */
export function offeredIn(mails: Mail[], now = Date.now()): string[] {
  const f = answered(mails, now); if (f) return f.pick ? [f.pick, ...f.times.filter((x) => x !== f.pick)] : f.times;
  const last = mails.filter((m) => !m.robot && m.status !== 'failed' && m.direction === 'out').at(-1);
  return last ? timesIn(last.body ?? '', last.created_at).filter((t) => +new Date(t) > now) : [];
}
/**
 * After "Suggest a call": the times that were offered and are still ahead, once they answered. `pick` is the one their words mean, if only one fits. `other`: they named an offered day at another time.
 * A guess for one tap, never more: Alex has their answer in view, and the button says the whole time.
 */
export function answered(mails: Mail[], now = Date.now()): { times: string[]; pick?: string; other?: string } | null {
  const real = mails.filter((m) => !m.robot && m.status !== 'failed'); if (real.at(-1)?.direction !== 'in') return null;
  let i = real.length - 1, times: string[] = []; for (; i >= 0 && !times.length; i--) if (real[i].direction === 'out') times = timesIn(real[i].body ?? '', real[i].created_at).filter((t) => +new Date(t) > now);
  if (!times.length) return null;
  const said = real.slice(i + 2).filter((m) => m.direction === 'in').map((m) => m.body ?? '').join('\n').toLowerCase(), min = clockIn(said);
  if (/\b(not|no|can't|cannot|won't|doesn't|isn't|neither|none|except)\b|n['’]t\b|(^|\s)(не|нет)(\s|$)/.test(said.replace(/no problem|why not/g, ''))) return { times };
  const score = (t: string) => {
    const d = new Date(t), l = local(t), name = (lang: string) => d.toLocaleDateString(lang, { weekday: 'long', timeZone: 'America/New_York' }).toLowerCase(), ru = name('ru');
    const week = said.includes(name('en-US')) || said.includes(name('es')) || said.includes(ru.slice(0, -1)) || new RegExp(`\\b${name('en-US').slice(0, 3)}(?:s|rs?)?\\b`).test(said), date = new RegExp(`(^|[^\\d:])${Number(l.day.slice(8))}(st|nd|rd|th)?(?![\\d:]|\\s*[ap]\\.?m)`).test(said);
    return Number(week) + Number(date) + (min === l.min ? 0.5 : 0);
  };
  const all = times.map(score), best = Math.max(...all), hit = best > 0 && all.filter((x) => x === best).length === 1 ? times[all.indexOf(best)] : undefined;
  if (!hit) return { times };
  return min !== null && min !== local(hit).min ? { times, ...(best >= 1 ? { other: moment(local(hit).day, min) } : {}) } : { times, pick: hit };
}
