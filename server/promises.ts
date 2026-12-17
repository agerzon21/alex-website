import { dayOf, inDays } from './next.js';

/** What a draft names that nobody has named before: prices, shares, lengths of time and days. It is counted here and not judged by the model, so no clever email can talk it out of it. */

/* ---------- Prices, shares, lengths of time ---------- */
const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, один: 1, одну: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6 };
/** How each is written, and what it is compared by. "$1,490", "1.490 $" and "1490 dollars" are the same, and so are "two weeks" and "2 semanas". */
const AMOUNT = /[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£]|(?:dollars?|bucks|usd|dólares|доллар\p{L}{0,2})(?!\p{L}))/giu, SHARE = /\d+\s?%/g;
const SPAN = /(?<!\p{L})(\d+|one|two|three|four|five|six|ten|una?|dos|tres|cuatro|cinco|seis|один|одну|два|две|три|четыре|пять|шесть) (?:(?:business|working) )?(days?|weeks?|months?|días?|semanas?|mes(?:es)?|день|дня|дней|недел[юияь]|месяц(?:а|ев)?)(?!\p{L})/giu;
const unit = (w: string) => (/^(w|s|н)/i.test(w) ? 'w' : /^(m|м)/i.test(w) ? 'm' : 'd');
export const amounts = (s: string): [string, string][] => [
  ...(s.match(AMOUNT) ?? []).map((x): [string, string] => [x.replace(/[.,]+$/, ''), `$${x.replace(/[.,]\d\d(?!\d)/, '').replace(/\D/g, '')}`]),
  ...(s.match(SHARE) ?? []).map((x): [string, string] => [x, x.replace(/\s/g, '')]),
  ...[...s.matchAll(SPAN)].map((m): [string, string] => [m[0], `${COUNT[m[1].toLowerCase()] ?? Number(m[1])}${unit(m[2])}`])];
/** What a text names that stands in none of the sources. */
export function unbacked(text: string, sources: string[]): string[] {
  const known = new Set(amounts(sources.join('\n')).map(([, k]) => k));
  return [...new Set(amounts(text).filter(([, k]) => !known.has(k)).map(([x]) => x))];
}

/* ---------- Days ---------- */
/** Weekdays from Sunday and months from January, in English, Spanish, Russian, Ukrainian and Portuguese. */
const WEEK = ['sunday|sun|domingo|воскресен\\p{L}{1,2}|неділ\\p{L}{1,2}', 'monday|mon|lunes|понедельник\\p{L}{0,2}|понеділ\\p{L}{1,3}|segunda-feira', 'tuesday|tues?|martes|вторник\\p{L}{0,2}|вівтор\\p{L}{1,3}|terça-feira', 'wednesday|wed|miércoles|miercoles|сред(?:а|у|ы|е|ой)|серед(?:а|у|и|і)|quarta-feira',
  'thursday|thurs?|thu|jueves|четверг\\p{L}{0,2}|четвер(?:а|і|у)?|quinta-feira', 'friday|fri|viernes|пятниц\\p{L}{1,2}|п.ятниц\\p{L}{1,2}|sexta-feira', 'saturday|sat|sábado|sabado|суббот\\p{L}{1,2}|субот\\p{L}{1,2}'];
const MONTH = ['january|jan|enero|январ\\p{L}|січ(?:ня|ень|ні)|janeiro', 'february|feb|febrero|феврал\\p{L}|лют(?:ого|ий|ому)|fevereiro', 'march|mar|marzo|март\\p{L}?|берез(?:ня|ень|ні)|março', 'april|apr|abril|апрел\\p{L}|квіт(?:ня|ень|ні)', 'may|mayo|ма[йяею]|трав(?:ня|ень|ні)|maio', 'june|jun|junio|июн\\p{L}|черв(?:ня|ень|ні)|junho',
  'july|jul|julio|июл\\p{L}|лип(?:ня|ень|ні)|julho', 'august|aug|agosto|август\\p{L}?|серп(?:ня|ень|ні)', 'september|sept?|septiembre|сентябр\\p{L}|верес(?:ня|ень|ні)|setembro', 'october|oct|octubre|октябр\\p{L}|жовт(?:ня|ень|ні)|outubro', 'november|nov|noviembre|ноябр\\p{L}|листопад\\p{L}?|novembro', 'december|dec|diciembre|декабр\\p{L}|груд(?:ня|ень|ні)|dezembro'];
const any = (l: string[]) => `(${l.join('|')})`, nth = (l: string[], w: string) => l.findIndex((x) => new RegExp(`^(?:${x})$`, 'iu').test(w)), re = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}$])(?:${s})(?![\\p{L}\\p{N}])`, 'giu');
const NO_DAY = '(?![\\d:%/]|[.,]\\d)', TH = '(?:st|nd|rd|th)?';
const FORMS = {
  iso: /(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/g,
  month: re(`${any(MONTH)}\\.? (?:the )?(\\d{1,2})${TH}${NO_DAY}`), day: re(`(\\d{1,2})(?:${TH}|º|ro)(?: of| de)? ${any(MONTH)}`),
  slash: /(?<![\d/])(?:(on|by|until|till|before|for|el|para el|antes del|до|к) )?(\d{1,2})\/(\d{1,2})(\/\d{2,4})?(?![\d/%])/gi,
  nth: re('(?:(?:on|by|until|till|before|from) the (\\d{1,2})(?:st|nd|rd|th)|el día (\\d{1,2}))'), week: re(any(WEEK)),
  in: re(`(?:by|until|till|before|in|for|end of|early|late|mid|para|en|antes de|hasta|finales de|в|к|до|конц\\p{L}|em|até)(?: the| early| late| mid| end of|-)* ${any(MONTH)}`),
};
/** Days without a number. The second part: which days they mean, counted from today, or a name of their own. */
const SOON: [string, (today: string) => string[]][] = [
  ['(?:the )?day after tomorrow|pasado mañana|послезавтра|післязавтра', (t) => [plus(t, 2)]], ['tomorrow|(?<!(?:la|esta|cada|hasta) )mañana|завтра|amanhã', (t) => [plus(t, 1)]], ['tonight|today|esta noche|hoy|сегодня|сьогодні|hoje', (t) => [t]],
  ['next week|(?:la )?próxima semana|(?:la )?semana que viene|на следующей неделе|следующ\\p{L}{2} недел\\p{L}|наступн\\p{L}{2,3} тиж\\p{L}{2,3}', (t) => days7(t, 1)], ['(?:this|end of (?:the|this)|within the|later this) week|(?:esta|final de la|fin de la) semana|на этой неделе|до конца недели|цього тижня', (t) => days7(t, 0)],
  ['(?:this|next|the|over the|on the) weekend|(?:este|el|próximo) fin de semana|на выходных|(?:к|до) выходны\\p{L}', (t) => [...days7(t, 0).slice(5), ...days7(t, 1).slice(5)]], ['next month|(?:el )?próximo mes|(?:el )?mes que viene|в следующем месяце', (t) => month(plus(`${t.slice(0, 7)}-28`, 5))], ['(?:this|end of (?:the|this)|within the) month|este mes|(?:fin|final|finales) de mes|в этом месяце|до конца месяца', (t) => month(t)],
  ['next year|(?:el )?próximo año|(?:el )?año que viene|в следующем году', () => []], ['(?:this|end of (?:the|this)) year|este año|(?:fin|final|finales) de año|до конца года', () => []],
  ['(?:with)?in (?:(?:just |about )?a (?:week|month)|(?:just )?(?:a|the next|the coming) (?:few|couple(?: of)?) (?:days|weeks|months))|en (?:unos|pocos) (?:días|meses)|en (?:unas|pocas) semanas|(?:через|за) (?:неделю|месяц|пару (?:дней|недель)|несколько (?:дней|недель))', () => []],
  ['(?:by|before|until|till|in time for) (?:christmas|xmas)|(?:antes de|para|hasta) (?:la )?navidad|(?:до|к) рождеств\\p{L}', (t) => [`${t.slice(0, 4)}-12-25`]], ["(?:by|before|until|till|in time for) (?:the )?(?:new year(?:'s)?|holidays|thanksgiving|easter)|(?:antes de|para|hasta) (?:el )?año nuevo|(?:до|к) новому году|до нового года", () => []],
];
const SOONER = SOON.map(([s, of]) => [re(s), of] as const);
const plus = (d: string, n: number) => inDays(n, `${d}T12:00:00Z`), weekdayOf = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay(), two = (n: number | string) => String(n).padStart(2, '0');
const days7 = (t: string, n: number) => { const from = plus(t, ((1 - weekdayOf(t) - 7) % 7) + n * 7); return [0, 1, 2, 3, 4, 5, 6].map((i) => plus(from, i)); }, month = (t: string) => Array.from({ length: 31 }, (_, i) => `${t.slice(0, 7)}-${two(i + 1)}`);
const even = (s: string) => s.normalize('NFC').replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
/** One day or one stretch of days in a text. `key` is what it is called, `days` are the days it can mean, and `exact` says that it names them one by one. */
interface Named { at: number; text: string; keys: string[]; days: string[]; exact: boolean }
/** "every Monday", "last Monday", "on Mondays" and "los lunes" promise nothing. */
const HABIT = /(?:every|each|last|past|since|yesterday|los|cada|todos los|кажд\p{L}{2,3}|прошл\p{L}{2,3}|по) $/iu, SHORT = /^(?:sun|mon|tues?|wed|thurs?|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)(?![\p{L}])/u;
export function daysIn(text: string, today = dayOf()): Named[] {
  let s = text; const out: Named[] = [];
  const add = (at: number, t: string, keys: string[], days: string[], exact: boolean) => { out.push({ at, text: t.trim(), keys, days, exact }); s = s.slice(0, at) + '\u0001'.repeat(t.length) + s.slice(at + t.length); };
  /** Without a year it is the next one, unless it was only just. */
  const date = (at: number, t: string, m: number, d: number, year = '') => { if (m < 1 || m > 12 || d < 1 || d > 31) return; const y = year || (`${today.slice(0, 4)}-${two(m)}-${two(d)}` < plus(today, -60) ? Number(today.slice(0, 4)) + 1 : today.slice(0, 4)), iso = `${y}-${two(m)}-${two(d)}`; add(at, t, [`${m}/${d}`, `w${weekdayOf(iso)}`, `the ${d}`], [iso], true); };
  const each = (r: RegExp, f: (m: RegExpMatchArray) => void) => { for (const m of [...s.matchAll(r)]) f(m); };
  each(FORMS.iso, (m) => date(m.index!, m[0], +m[2], +m[3], m[1]));
  each(FORMS.month, (m) => date(m.index!, m[0], nth(MONTH, m[1]) + 1, +m[2]));
  each(FORMS.day, (m) => { if (m[2] !== 'may') date(m.index!, m[0], nth(MONTH, m[2]) + 1, +m[1]); });
  each(FORMS.slash, (m) => { if (m[1] || m[4]) date(m.index!, m[0], +m[2], +m[3]); });
  each(FORMS.nth, (m) => { const d = +(m[1] ?? m[2]); if (d >= 1 && d <= 31) add(m.index!, m[0], [`the ${d}`], [], true); });
  for (const [i, [r, of]] of SOONER.entries()) each(r, (m) => add(m.index!, m[0], [`soon ${i}`], of(today), i < 3));
  each(FORMS.in, (m) => { const n = nth(MONTH, m[1]) + 1, y = Number(today.slice(0, 4)) + (n < +today.slice(5, 7) ? 1 : 0); add(m.index!, m[0], [`month ${n}`], month(`${y}-${two(n)}`), false); });
  each(FORMS.week, (m) => { if (HABIT.test(s.slice(Math.max(0, m.index! - 12), m.index!))) return; const w = nth(WEEK, m[1]); add(m.index!, m[0], [`w${w}`], [plus(today, (w - weekdayOf(today) + 7) % 7)], true); });
  // "Friday, January 5" is one day, not two.
  return out.sort((a, b) => a.at - b.at).reduce<Named[]>((l, x) => {
    const p = l.at(-1), gap = p && text.slice(p.at + p.text.length, x.at);
    if (p && p.exact && x.exact && gap !== undefined && /^[.,]?\s?(?:the |el |día )?$/i.test(gap)) l[l.length - 1] = { ...(p.keys.length > 1 ? p : x), at: p.at, text: text.slice(p.at, x.at + x.text.length) };
    else l.push(x); return l; }, []);
}
/** The sentence around a place in a text. */
const around = (s: string, at: number) => { const before = s.slice(0, at).split(/(?<=[.!?])\s+(?=\p{Lu})|\n/u).at(-1)!, after = s.slice(at).match(/^.*?(?:[.!?](?=\s+[\p{Lu}¿¡]|\s*\n|\s*$)|\n|$)/su)![0]; return before + after; };
/** Alex says in it that work will be done. "You need it by Friday" and "I can't promise Friday" say no such thing, and neither does a question or a time to talk. */
const ready = (s: string) => !/\?\s*$/.test(s) && !/\b(?:call|talk|speak|phone|meet)\b|(?<!\p{L})(?:llam|habl|позвон|созвон|поговор)/iu.test(s) && !/\b(not|never|cannot|whether|depends|you (?:want|need|asked|said|wrote|mentioned|would like)|quiere|necesita|pide|dijo|depende)\b|n['’]t\b|(?<!\p{L})(?:не|хотите|нужно вам|вам нужн\p{L}|просите|no (?:puedo|le|te|lo|es|está|prometo))(?!\p{L})/iu.test(s)
  && (/(?:\b(?:i|we|you|it|that|everything)['’]ll|\b(?:will|can)\b|^\W*(?:yes|sure|of course|no problem)\b)/i.test(s) && /\b(ready|done|finish(?:ed)?|completed?|live|online|up and running|launch(?:ed)?|deliver(?:ed)?|have (?:it|your|the)|get it|built?|send|show|see|share|start|begin|fix(?:ed)?|repair(?:ed)?|write|update|change)\b/i.test(s)
    || /(?<!\p{L})(?:list[oa]|terminad[oa]|termino|entreg\p{L}+|en línea|publicad[oa]|(?:le|te) (?:envío|mando|muestro|enseño)|empiezo|готов\p{L}*|пришлю|отправлю|покажу|начну|сдела\p{L}+|законч\p{L}+|запущ\p{L}+|запуст\p{L}+|опубликую)(?!\p{L})/iu.test(s));
/**
 * The days a draft names that neither Alex nor the site nor the calendar has named. `mine` is what Alex and the site say, `heard` is what the client wrote and when the calendar has time for a call.
 * A day the client named may come up again ("you open on March 8"), but when the draft promises work by then, that is still for Alex to say. The same for a day on which Alex only has time to talk.
 */
export function unnamed(draft: string, mine: string[], heard: string[] = [], today = dayOf()): string[] {
  const text = even(draft), set = (l: string[]) => { const n = daysIn(even(l.join('\n')), today); return { keys: new Set(n.flatMap((x) => x.keys)), days: new Set(n.filter((x) => x.exact).flatMap((x) => x.days)) }; }, own = set(mine), said = set(heard);
  /** The number of a day and its weekday belong together: "the 5th" only counts by its number, "January 5" not by somebody's "Friday". */
  const has = (x: Named, by: typeof own) => (x.days.length === 1 && x.keys.length > 1 ? by.keys.has(x.keys[0]) : x.keys.some((k) => by.keys.has(k))) || x.days.some((d) => by.days.has(d));
  const odd = daysIn(text, today).filter((x) => {
    const s = around(text, x.at), vague = !x.exact || /^(?:today|tonight|hoy|сегодня|сьогодні|hoje)$/i.test(x.text);
    if (SHORT.test(x.text) || (/^(?:Sun|Mon|Wed|Sat|Tue|Fri)$/.test(x.text) && !/^[.,]/.test(text.slice(x.at + 3)) && !/(?:on|by|next|this|until) $/i.test(text.slice(0, x.at)))) return false;
    if (vague && /\?\s*$/.test(s)) return false; // "Do you need it next month?" asks, and promises nothing.
    if (/^(?:today|hoy|сегодня|сьогодні|hoje)$/i.test(x.text) && !/\b(?:I|we)(?:['’]ll| will| can)\b|(?<!\p{L})(?:le envío|te envío|пришлю|отправлю|сделаю)/iu.test(s)) return false; // "The tools you use today".
    return !has(x, own) && (!has(x, said) || ready(s));
  });
  return [...new Set(odd.map((x) => x.text))];
}
