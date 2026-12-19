/**
 * Input documents (code name; clients read "Check-in"): when we need answers or things from a client after the yes, Alex (or a Claude agent, as JSON) writes one for a project,
 * the client gets an email, answers one question per screen, and presses Send. Alex December 19, 2026 (#242, #243). Shared by the server, the admin and the portal,
 * so the rules a client meets are the ones the server checks. The format is described in docs/redesign/INPUT-DOCS.md.
 *
 * Two kinds of question:
 *  - choice: options as cards (a picture, a live preview, or words), exactly one recommended, always "Something else" at the end, a note under any pick;
 *  - need: something we need from them (a text, an address, a number, a date, a pick from a list or their own, files, a login), with a step-by-step guide and "I can't".
 * Everything here is plain text: nothing is ever shown as HTML, and links are only https.
 */
import { typedSecret } from './access.js';

/** What the client reads. One place, so a rename is one line. */
export const CHECKIN = 'Check-in';
export const FORMAT = 'gerz-input/1';

export type FieldType = 'text' | 'url' | 'address' | 'number' | 'date' | 'pick' | 'file' | 'login';
export const FIELD_TYPES: FieldType[] = ['text', 'url', 'address', 'number', 'date', 'pick', 'file', 'login'];
export interface Option { id: string; title: string; text?: string; /** An uploaded picture's name, or a path on our own site. */ image?: string; /** A real build to open in a new tab: https only. */ preview?: string; recommended?: boolean }
export interface Step { text: string; image?: string; /** A page to open for this step: https only. */ link?: string }
export interface Field { type: FieldType; placeholder?: string; /** pick: the list. */ options?: string[]; /** pick: their own entry is allowed (default yes). */ own?: boolean; /** file: more than one. */ multiple?: boolean; /** file: pictures only. */ images?: boolean; /** login: what it is for, as the login box will name it. */ service?: string }
interface Base { id: string; title: string; /** One sentence at most: what it is and why. Shown in its own color. */ tldr?: string; /** More, folded. */ details?: string; /** A picture on top of the question. */ image?: string }
export interface ChoiceQ extends Base { kind: 'choice'; options: Option[] }
export interface NeedQ extends Base { kind: 'need'; field: Field; guide?: Step[]; /** A short reason, shown above the field. */ why?: string }
export type Question = ChoiceQ | NeedQ;
export interface InputDoc { format?: string; title: string; intro?: string; minutes?: number; questions: Question[] }

/** The answers. A choice: an option, or 'else' with their words. A need: a value, files, a login sent through the login box (the number of what they sent, never the login), the login box later while it isn't set up, or "I can't" with why. */
export interface ChoiceA { pick: string; note?: string; else?: string }
export interface NeedA { value?: string; own?: boolean; files?: { id: number; name: string }[]; box?: 'later' | 'sent'; /** box 'sent': which secret_box row, checked on the server to be of this project. */ login?: number; cant?: boolean; why?: string }
export type Answer = ChoiceA | NeedA;
export type Answers = Record<string, Answer>;

export type DocStatus = 'draft' | 'open' | 'done';
/** One document as the client gets it. */
export interface ClientDoc { id: number; project_id: number; project: string; version: number; status: DocStatus; title: string; doc: InputDoc; answers: Answers; sent_at: string | null; opened_at: string | null; /** Answered of all. */ done: number; total: number; /** Our login box is set up (secretbox): then "I'll send it there once it's ready" no longer counts as an answer. */ box_ready?: boolean }
/** Their list. `on`: the site's address or the project's name; `minutes`: how long it takes (Alex #254, the next one after a Send). */
export interface ClientDocs { docs: (Omit<ClientDoc, 'doc' | 'answers'> & { on?: string; minutes?: number })[] }
/** One answer as Alex sees it: what, when, and by whom. */
export interface Said { value: Answer; at: string; by: string }
export interface Sent { id: number; at: string; name: string | null; email: string | null; answers: Answers }
export interface AdminDoc extends Omit<ClientDoc, 'answers' | 'project'> { answers: Record<string, Said>; images: { name: string; size: number }[]; missing: string[]; created_at: string; updated_at: string; emailed_at: string | null; reminded_at: string | null; seen_at: string | null; parent_id: number | null; sends: Sent[] }
/** person.drafts: their drafts on all their projects, to send together (Alex #254); draft_ids: which ones, so Send together sends only those. */
export interface AdminDocs { docs: AdminDoc[]; person: { id: number; name: string | null; email: string | null; drafts?: number; draft_ids?: number[] } }
/** One check-in on the client's page (admin/inputdocs/person/<id>). */
export interface PersonDoc { id: number; project_id: number; project: string; on: string; title: string; minutes: number; total: number; missing: string[] }
export interface PersonDocs { person: { id: number; name: string | null; email: string | null }; drafts: PersonDoc[]; open: PersonDoc[] }

/**
 * The title already starts with this name, case and punctuation aside, and as a whole word: "QiQ Social: five quick things" starts with "QiQ Social" (and with "qiq-social"),
 * "Kimchi" does not start with "Kim". So a list never reads "QiQ Social: QiQ Social: five quick things".
 */
export function namedFirst(title: string, name: string | null | undefined): boolean {
  const al = /[\p{L}\p{N}]/u, want = [...(name ?? '').toLowerCase()].filter((c) => al.test(c)), t = [...title.toLowerCase()];
  if (!want.length) return false;
  let i = 0, k = 0;
  for (; i < t.length && k < want.length; i++) { if (!al.test(t[i])) continue; if (t[i] !== want[k]) return false; k++; }
  return k === want.length && !(i < t.length && al.test(t[i]));
}
/** "neptolab.com: What we need", or the title alone when it starts with where it is or the project's name already. */
export const withProject = (on: string, title: string, project?: string | null) => (namedFirst(title, on) || namedFirst(title, project) ? title : `${on}: ${title}`);

const LIMITS = { questions: 40, options: 6, steps: 12, list: 60, title: 120, tldr: 220, details: 2000, text: 400, intro: 300 };
export const MAX_IMAGE = 3_000_000;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** A picture uploaded with the document: a plain name with a picture's ending. Never an address on another site. */
export const IMAGE_NAME = /^[A-Za-z0-9][\w.-]{0,78}\.(png|jpe?g|webp|gif)$/i;
/** Or a path on our own site (the portal only loads pictures from here). */
const OWN = /^(https:\/\/www\.gerz\.dev)?\/(?!\/)[\w./-]{1,200}\.(png|jpe?g|webp|gif|avif|svg)$/i;
export const isOwnPath = (s: string) => OWN.test(s) && !s.includes('..') && !/^(https:\/\/www\.gerz\.dev)?\/api\//i.test(s); // Never an address of the API, which a browser would ask with the client's cookies.
const HTTPS = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{2,5})?(\/[^\s<>"'`\\]*)?$/i;
export const isHttps = (s: string) => s.length <= 500 && HTTPS.test(s);

/** One mistake in a document, with where it is, so a Claude agent can fix its JSON. */
export class DocError extends Error {}
const bad = (where: string, what: string): never => { throw new DocError(`${where}: ${what}`); };
const words = (v: unknown, where: string, max: number, need = false): string | undefined => {
  if (v === undefined || v === null || v === '') return need ? bad(where, 'is missing') : undefined;
  if (typeof v !== 'string') return bad(where, 'must be text');
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g, '').trim();
  if (!s) return need ? bad(where, 'is empty') : undefined;
  if ([...s].length > max) bad(where, `is longer than ${max} characters`);
  const secret = typedSecret(s); if (secret) bad(where, `looks like ${secret}. No passwords or keys in a document`);
  return s;
};
const picture = (v: unknown, where: string) => { const s = words(v, where, 220); if (s !== undefined && !IMAGE_NAME.test(s) && !isOwnPath(s)) bad(where, 'must be the name of a picture uploaded with the document (logo-a.png) or a path on www.gerz.dev. Pictures from other sites are never loaded'); return s; };
const link = (v: unknown, where: string) => { const s = words(v, where, 500); if (s !== undefined && !isHttps(s)) bad(where, 'must be an https:// address'); return s; };
const idOf = (v: unknown, where: string, seen: Set<string>) => { if (typeof v !== 'string' || !ID.test(v)) bad(where, 'id must be 1 to 40 small letters, digits or dashes'); if (seen.has(v as string)) bad(where, `id "${v}" is used twice`); seen.add(v as string); return v as string; };
const yes = (v: unknown, where: string) => { if (v !== undefined && typeof v !== 'boolean') bad(where, 'must be true or false'); return v === true; };

/** Reads a document from JSON (or an object), checks every part and gives back only what is known. Throws DocError with the place of the first mistake. */
export function parseDoc(input: unknown): InputDoc {
  let o: any = input;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { bad('JSON', `could not be read (${(e as Error).message.slice(0, 120)})`); } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) bad('The document', 'must be a JSON object');
  if (o.format !== undefined && o.format !== FORMAT) bad('format', `must be "${FORMAT}"`);
  const title = words(o.title, 'title', LIMITS.title, true)!, intro = words(o.intro, 'intro', LIMITS.intro);
  let minutes: number | undefined;
  if (o.minutes !== undefined) { if (!Number.isInteger(o.minutes) || o.minutes < 1 || o.minutes > 60) bad('minutes', 'must be a whole number from 1 to 60'); minutes = o.minutes; }
  if (!Array.isArray(o.questions) || !o.questions.length) bad('questions', 'must be a list with at least one question');
  if (o.questions.length > LIMITS.questions) bad('questions', `has more than ${LIMITS.questions}`);
  const seen = new Set<string>();
  const questions: Question[] = o.questions.map((x: any, i: number): Question => {
    const at = `questions[${i}]`;
    if (!x || typeof x !== 'object') bad(at, 'must be an object');
    const id = idOf(x.id, at, seen), base = { id, title: words(x.title, `${at}.title`, LIMITS.title, true)!, ...opt('tldr', words(x.tldr, `${at}.tldr`, LIMITS.tldr)), ...opt('details', words(x.details, `${at}.details`, LIMITS.details)), ...opt('image', picture(x.image, `${at}.image`)) };
    if (x.kind === 'choice') {
      if (!Array.isArray(x.options) || x.options.length < 2) bad(`${at}.options`, 'needs at least two options ("Something else" is added by itself)');
      if (x.options.length > LIMITS.options) bad(`${at}.options`, `has more than ${LIMITS.options}`);
      const own = new Set<string>(['else']);
      const options: Option[] = x.options.map((y: any, j: number): Option => {
        const w = `${at}.options[${j}]`; if (!y || typeof y !== 'object') bad(w, 'must be an object');
        if (y.id === 'else') bad(w, 'id "else" is kept for "Something else", which is added by itself');
        return { id: idOf(y.id, w, own), title: words(y.title, `${w}.title`, LIMITS.title, true)!, ...opt('text', words(y.text, `${w}.text`, LIMITS.text)), ...opt('image', picture(y.image, `${w}.image`)), ...opt('preview', link(y.preview, `${w}.preview`)), ...(yes(y.recommended, `${w}.recommended`) ? { recommended: true } : {}) };
      });
      const rec = options.filter((y) => y.recommended).length;
      if (rec !== 1) bad(`${at}.options`, `must have exactly one option with "recommended": true (it has ${rec})`);
      return { ...base, kind: 'choice', options };
    }
    if (x.kind === 'need') {
      const f = x.field; if (!f || typeof f !== 'object') bad(`${at}.field`, 'is missing');
      if (!FIELD_TYPES.includes(f.type)) bad(`${at}.field.type`, `must be one of ${FIELD_TYPES.join(', ')}`);
      const field: Field = { type: f.type, ...opt('placeholder', words(f.placeholder, `${at}.field.placeholder`, 80)) };
      if (f.type === 'pick') {
        if (!Array.isArray(f.options) || !f.options.length) bad(`${at}.field.options`, 'needs the list to pick from');
        if (f.options.length > LIMITS.list) bad(`${at}.field.options`, `has more than ${LIMITS.list}`);
        field.options = [...new Set(f.options.map((v: unknown, j: number) => words(v, `${at}.field.options[${j}]`, 120, true)!))] as string[];
        field.own = f.own === undefined ? true : yes(f.own, `${at}.field.own`);
      }
      if (f.type === 'file') { if (yes(f.multiple, `${at}.field.multiple`)) field.multiple = true; if (yes(f.images, `${at}.field.images`)) field.images = true; }
      if (f.type === 'login') { const s = words(f.service, `${at}.field.service`, 80); if (s) field.service = s; }
      if (x.guide !== undefined && !Array.isArray(x.guide)) bad(`${at}.guide`, 'must be a list of steps');
      if ((x.guide ?? []).length > LIMITS.steps) bad(`${at}.guide`, `has more than ${LIMITS.steps} steps`);
      const guide: Step[] = (x.guide ?? []).map((s: any, j: number): Step => {
        const w = `${at}.guide[${j}]`, one = typeof s === 'string' ? { text: s } : s;
        if (!one || typeof one !== 'object') bad(w, 'must be text or an object with "text"');
        return { text: words(one.text, `${w}.text`, LIMITS.text, true)!, ...opt('image', picture(one.image, `${w}.image`)), ...opt('link', link(one.link, `${w}.link`)) };
      });
      return { ...base, kind: 'need', field, ...(guide.length ? { guide } : {}), ...opt('why', words(x.why, `${at}.why`, LIMITS.tldr)) };
    }
    return bad(`${at}.kind`, 'must be "choice" or "need"');
  });
  return { format: FORMAT, title, ...opt('intro', intro), ...(minutes ? { minutes } : {}), questions };
}
function opt<K extends string, V>(k: K, v: V | undefined): { [P in K]?: V } { return (v === undefined ? {} : { [k]: v }) as { [P in K]?: V }; }

/** The pictures a document names that come with it (not those on our own site). */
export const imagesOf = (d: InputDoc) => [...new Set(d.questions.flatMap((q) => [q.image, ...(q.kind === 'choice' ? q.options.map((o) => o.image) : (q.guide ?? []).map((s) => s.image))]).filter((s): s is string => !!s && IMAGE_NAME.test(s)))];
/** About how long it takes: half a minute a choice, a minute for each thing we need. */
export const minutesOf = (d: InputDoc) => d.minutes ?? Math.max(1, Math.round(d.questions.reduce((n, q) => n + (q.kind === 'choice' ? 0.5 : 1), 0)));
export const recommendedOf = (q: ChoiceQ) => q.options.find((o) => o.recommended)!;

/** What the client sends for one question, checked and cut to what is known. Throws a message for the client. `secret`: text that looks like a password. */
export class AnswerError extends Error { constructor(message: string, public secret = false) { super(message); } }
export const SECRET_ANSWER = "That looks like a password, so it wasn't saved. Never type a login here: it goes through the login box.";
const said = (v: unknown, max: number): string => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new AnswerError('That could not be read.');
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g, '').trim();
  if ([...s].length > max) throw new AnswerError(`That is longer than ${max} characters.`);
  if (typedSecret(s)) throw new AnswerError(SECRET_ANSWER, true);
  return s;
};
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export function answerOf(q: Question, raw: unknown): Answer {
  const a: any = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  if (q.kind === 'choice') {
    const pick = String(a.pick ?? '');
    if (pick !== 'else' && !q.options.some((o) => o.id === pick)) throw new AnswerError('Choose one of the options.');
    const note = said(a.note, 1000), other = pick === 'else' ? said(a.else, 1000) : '';
    return { pick, ...(note ? { note } : {}), ...(other ? { else: other } : {}) };
  }
  if (!Object.keys(a).length) return {}; // Taken back: not answered.
  if (a.cant === true) { const why = said(a.why, 1000); return { cant: true, ...(why ? { why } : {}) }; }
  const t = q.field.type;
  // Sent through the login box (secretbox): only the number of what they sent is kept, and the server checks it is of this project. 'later' while our box isn't set up yet.
  if (t === 'login') {
    if (a.box === 'sent') { const id = Number(a.login); if (!Number.isInteger(id) || id <= 0) throw new AnswerError('Send the login through the login box first.'); return { box: 'sent', login: id }; }
    if (a.box !== 'later') throw new AnswerError('Choose how you send the login.');
    return { box: 'later' };
  }
  if (t === 'file') {
    if (!Array.isArray(a.files)) throw new AnswerError('Choose a file first.');
    const files = a.files.slice(0, 30).map((f: any) => ({ id: Number(f?.id), name: said(String(f?.name ?? 'file').slice(0, 200), 200) || 'file' })).filter((f: { id: number }) => Number.isInteger(f.id) && f.id > 0);
    return { files: [...new Map(files.map((f: { id: number }) => [f.id, f])).values()] as NeedA['files'] };
  }
  let value = said(a.value, t === 'address' ? 500 : 300);
  if (!value) return {};
  if (t === 'url') { if (!/^https?:\/\//i.test(value)) value = `https://${value}`; if (!/^https?:\/\/[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(value) || value.length > 300) throw new AnswerError('That address looks incomplete. For example: example.com'); }
  if (t === 'number' && !/^[0-9][0-9 ,.\-]{0,39}$/.test(value)) throw new AnswerError('Only digits, please. Spaces and dashes are fine.');
  if (t === 'date' && !DAY.test(value)) throw new AnswerError('Choose a date.');
  if (t === 'pick') { const listed = q.field.options!.includes(value); if (!listed && !q.field.own) throw new AnswerError('Choose one from the list.'); return { value, ...(listed ? {} : { own: true }) }; }
  return { value };
}
/** Whether a question counts as answered. `boxReady`: our login box is set up, so a login must have come through it; "once it's ready" was only for while it wasn't. */
export function isAnswered(q: Question, a: Answer | undefined, boxReady = false): boolean {
  if (!a) return false;
  // A pick counts only while its option is still there: Alex may edit an open check-in.
  if (q.kind === 'choice') { const c = a as ChoiceA; return c.pick === 'else' ? !!c.else?.trim() : q.options.some((o) => o.id === c.pick); }
  const n = a as NeedA;
  return !!n.cant || (q.field.type === 'login' ? (n.box === 'later' && !boxReady) || n.box === 'sent' : q.field.type === 'file' ? !!n.files?.length : !!n.value?.trim());
}
export const progressOf = (d: InputDoc, a: Answers, boxReady = false) => ({ done: d.questions.filter((q) => isAnswered(q, a[q.id], boxReady)).length, total: d.questions.length });
/** They said they'd send a login once our box was ready, and it is now: open again until it comes through the box. */
export const boxWaits = (q: Question, a: Answer | undefined, boxReady: boolean) => boxReady && q.kind === 'need' && q.field.type === 'login' && (a as NeedA | undefined)?.box === 'later' && !(a as NeedA).cant;

/** An answer in words, for Alex's email, the admin and an agent. */
export function answerText(q: Question, a: Answer | undefined, boxReady = false): string {
  if (boxWaits(q, a, boxReady)) return "Not sent yet: they said they'd send it once the login box was ready, and it is now";
  if (!a || !isAnswered(q, a)) return 'Not answered';
  if (q.kind === 'choice') {
    const c = a as ChoiceA, o = q.options.find((x) => x.id === c.pick);
    return [c.pick === 'else' ? `Something else: ${c.else}` : `${o?.title ?? c.pick}${o?.recommended ? ' (recommended)' : ''}`, c.note ? `Change: ${c.note}` : ''].filter(Boolean).join('\n');
  }
  const n = a as NeedA;
  if (n.cant) return `Can't: ${n.why || 'no reason given'}`;
  if (n.box === 'sent') return 'Sent through the login box';
  if (n.box) return 'Sends it through the login box when it is ready';
  if (n.files) return `Files: ${n.files.map((f) => f.name).join(', ')}`;
  return `${n.value}${n.own ? ' (their own)' : ''}`;
}
