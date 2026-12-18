import { inflateRawSync } from 'node:zlib';
import { one, q, type Row } from './db.js';
import { meet } from './meet.js';
import { Fail, str } from './util.js';

/**
 * The transcript of a call (Alex, December 18, 2026, #193): pasted on the call sheet, or a .txt, .vtt or .docx file, or fetched by itself once the Google integration exists (meet.ts).
 * It is kept for Alex alone, with the estimate (call_transcripts in booking-tables.ts). It never goes to the client: no email, no PDF, no portal, no recap text. Only the prompt for Claude
 * and the analysis after the call read it, trimmed to a size that fits, with a note saying what was left out.
 *   GET  admin/transcripts?person=:id[&estimate=:id]   {transcript}   the one for that estimate, or the person's newest without one
 *   POST admin/transcripts  {person_id, estimate_id?, event_id?, text?, file?: {name, data}}   saves it (one per estimate); a file is read here
 *   POST admin/transcripts/:id/remove
 */
export const MOST = 400_000;
/** What the prompts carry at most: the prompt for Claude Code, and the assistant's recap after the call. */
export const TRANSCRIPT_MOST = { prompt: 60_000, recap: 20_000 };
export interface Transcript { id: number; person_id: number; estimate_id: number | null; event_id: number | null; text: string; source: string; name: string; chars: number; updated_at: string }
const SELECT = `id::int, person_id::int, estimate_id::int, event_id::int, text, source, name, length(text) AS chars, updated_at`;

/* ---------- Reading what was given ---------- */
const clean = (s: string) => s.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const entities = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Math.min(0x10ffff, Number(d)))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** WebVTT, as Zoom, Teams and Meet's caption tools write it: the words, with "Name: " where a voice is named, one line per turn. */
export function fromVtt(s: string): string {
  const out: string[] = [], blocks = clean(s.replace(/^\uFEFF/, '')).split(/\n\n+/);
  let last = '';
  for (const block of blocks) {
    const lines = block.split('\n');
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    for (const l of lines.slice(at + 1)) {
      const voice = /<v(?:\.[^ >]*)?\s+([^>]+)>/.exec(l)?.[1]?.trim() ?? '', words = entities(l.replace(/<[^>]*>/g, '')).trim();
      if (!words) continue;
      const named = /^([^:]{1,40}):\s+(.*)$/.exec(words), who = voice || '';
      if (who && who === last && out.length) out[out.length - 1] += ` ${words}`;
      else if (who) out.push(`${who}: ${words}`);
      else if (named && out.length && out[out.length - 1].startsWith(`${named[1]}: `)) out[out.length - 1] += ` ${named[2]}`;
      else out.push(words);
      last = who;
    }
  }
  return out.join('\n');
}
/** A Word file: the text of word/document.xml, paragraph by paragraph. Read by hand from the zip, with a limit on how large it may unpack, so a zip bomb can't hurt. */
export function fromDocx(b: Buffer): string {
  const fail = (): never => { throw new Fail(400, "That Word file couldn't be read. Save it again as .docx, or copy the text and paste it."); };
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) if (b.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) fail();
  const count = b.readUInt16LE(end + 10), dir = b.readUInt32LE(end + 16);
  for (let i = 0, at = dir; i < count && at + 46 <= b.length; i++) {
    if (b.readUInt32LE(at) !== 0x02014b50) fail();
    const method = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), n = b.readUInt16LE(at + 28), x = b.readUInt16LE(at + 30), c = b.readUInt16LE(at + 32), local = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + n);
    at += 46 + n + x + c;
    if (name !== 'word/document.xml') continue;
    if (local + 30 > b.length || b.readUInt32LE(local) !== 0x04034b50) fail();
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), data = b.subarray(start, start + size);
    let xml: string;
    try { xml = (method === 0 ? data : method === 8 ? inflateRawSync(data, { maxOutputLength: 20_000_000 }) : fail()).toString('utf8'); } catch (e) { if (e instanceof Fail) throw e; return fail(); }
    return clean(entities(xml.replace(/<w:tab\/>/g, '\t').replace(/<w:(br|cr)\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')));
  }
  return fail();
}
/** What was pasted or uploaded, as plain text. */
export function readTranscript(b: Row): { text: string; source: 'paste' | 'txt' | 'vtt' | 'docx'; name: string } {
  const f = b.file && typeof b.file === 'object' ? b.file : null;
  if (!f) return { text: clean(str(b.text, MOST + 1000)), source: 'paste', name: '' };
  const name = str(f.name, 200).replace(/[\p{Cc}\p{Cf}/\\]/gu, ''), ext = /\.([a-z]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  if (typeof f.data !== 'string' || !/^[A-Za-z0-9+/=\s]*$/.test(f.data)) throw new Fail(400, 'That file could not be read.');
  const raw = Buffer.from(f.data, 'base64');
  if (raw.length > 4_000_000) throw new Fail(413, 'That file is larger than 4 MB. Copy the text and paste it instead.');
  if (ext === 'docx') return { text: fromDocx(raw), source: 'docx', name };
  const words = raw.toString('utf8');
  if (ext === 'vtt' || /^\uFEFF?WEBVTT/.test(words)) return { text: fromVtt(words), source: 'vtt', name };
  if (ext === 'txt' || ext === 'text' || ext === 'md' || ext === 'srt') return { text: clean(ext === 'srt' ? fromVtt(`WEBVTT\n\n${words.replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2')}`) : words), source: ext === 'srt' ? 'vtt' : 'txt', name };
  throw new Fail(400, 'Take a .txt, .vtt or .docx file, or paste the text.');
}

/* ---------- For the prompts ---------- */
/** The transcript for an estimate: its own, or else the person's newest that belongs to no estimate yet. */
export async function transcriptFor(person: number, estimate: number | null): Promise<Transcript | null> {
  return ((await one(`SELECT ${SELECT} FROM call_transcripts WHERE person_id = $1 AND (estimate_id = $2 OR estimate_id IS NULL) ORDER BY (estimate_id IS NOT DISTINCT FROM $2::bigint) DESC, updated_at DESC LIMIT 1`, [person, estimate])) as Transcript | undefined) ?? null;
}
/**
 * Trimmed to `max` characters: the beginning (two thirds) and the end (one third), cut at a line, with a clear word about what is missing in the middle.
 * The note stands before the text and says how long it was, so neither Alex nor Claude takes it for the whole call.
 */
export function trimmed(text: string, max: number): { text: string; note: string; cut: boolean } {
  const t = text.trim(), n = t.length;
  if (n <= max) return { text: t, note: `The whole transcript, ${n.toLocaleString('en-US')} characters.`, cut: false };
  const head = Math.floor(max * 2 / 3), tail = max - head, a = t.slice(0, head), z = t.slice(n - tail);
  const top = a.lastIndexOf('\n') > head * 0.8 ? a.slice(0, a.lastIndexOf('\n')) : a, end = z.indexOf('\n') >= 0 && z.indexOf('\n') < tail * 0.2 ? z.slice(z.indexOf('\n') + 1) : z, gone = n - top.length - end.length;
  return { text: `${top}\n\n[… ${gone.toLocaleString('en-US')} characters from the middle of the call are left out here …]\n\n${end}`, cut: true,
    note: `TRIMMED: the transcript is ${n.toLocaleString('en-US')} characters; this carries the first ${top.length.toLocaleString('en-US')} and the last ${end.length.toLocaleString('en-US')}. If something seems missing, ask Alex, who has all of it.` };
}
/**
 * The part of a prompt about the transcript, for the prompt for Claude Code and the recap after the call (server/callflow.ts on the callflow branch):
 *   part('The transcript of the call', await transcriptPart(e.person_id, e.id, (s) => fence('The transcript', s, TRANSCRIPT_MOST.prompt + 500)))
 * `fence` marks it as data, the way that prompt marks "What they said". Without a transcript it says so.
 */
export async function transcriptPart(person: number, estimate: number | null, fence: (s: string) => string, max = TRANSCRIPT_MOST.prompt): Promise<string> {
  const t = await transcriptFor(person, estimate);
  if (!t?.text.trim()) return 'None was added. Work from what they said and the notes.';
  const x = trimmed(t.text, max);
  return `${x.note} It is the call as it was said, word for word by a machine, so names and numbers can be misheard: where it and "What they said" differ, ask.\n\n${fence(x.text)}`;
}

/* ---------- The admin ---------- */
export async function transcripts(id: string | undefined, rest: string | undefined, post: boolean, b: Row, url: URL): Promise<unknown> {
  const n = /^[1-9]\d{0,9}$/.test(id ?? '') ? Number(id) : 0;
  if (!post && !id) {
    const person = Number(url.searchParams.get('person')), estimate = Number(url.searchParams.get('estimate')) || null;
    if (!Number.isSafeInteger(person) || person < 1) throw new Fail(400, 'Whose transcript?');
    return { transcript: await transcriptFor(person, estimate) };
  }
  if (post && n && rest === 'remove') { const r = await one(`DELETE FROM call_transcripts WHERE id = $1 RETURNING id`, [n]); if (!r) throw new Fail(404, 'That transcript is gone.'); return { ok: true }; }
  if (post && !id) {
    const person = Number(b.person_id), estimate = b.estimate_id == null ? null : Number(b.estimate_id), event = b.event_id == null ? null : Number(b.event_id);
    if (!Number.isSafeInteger(person) || person < 1 || !(await one(`SELECT 1 FROM people WHERE id = $1`, [person]))) throw new Fail(404, 'That person is gone.');
    if (estimate !== null && !(await one(`SELECT 1 FROM estimates WHERE id = $1 AND person_id = $2`, [estimate, person]))) throw new Fail(404, 'That estimate is gone.');
    if (event !== null && !(await one(`SELECT 1 FROM events WHERE id = $1 AND person_id = $2`, [event, person]))) throw new Fail(404, 'That call is gone.');
    const t = readTranscript(b);
    if (!t.text) throw new Fail(400, 'There is no text in it.');
    if (t.text.length > MOST) throw new Fail(413, `That is longer than ${MOST.toLocaleString('en-US')} characters. Paste the part of the call that matters.`);
    return { transcript: await save(person, estimate, event, t.text, t.source, t.name) };
  }
  throw new Fail(404, 'Not found.');
}
async function save(person: number, estimate: number | null, event: number | null, text: string, source: string, name: string): Promise<Transcript> {
  // One per estimate. Without an estimate, the person's loose one is replaced: it belongs to the next estimate.
  const was = await one(`SELECT id FROM call_transcripts WHERE person_id = $1 AND estimate_id IS NOT DISTINCT FROM $2::bigint ORDER BY id DESC LIMIT 1`, [person, estimate]);
  const r = was
    ? await one(`UPDATE call_transcripts SET text = $2, source = $3, name = $4, event_id = COALESCE($5, event_id), updated_at = now() WHERE id = $1 RETURNING ${SELECT}`, [was.id, text, source, name, event])
    : await one(`INSERT INTO call_transcripts (person_id, estimate_id, event_id, text, source, name) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${SELECT}`, [person, estimate, event, text, source, name]);
  return r as Transcript;
}

/** After a call with a Meet link ends, its transcript comes by itself, once the integration exists (meet.ts). Until then this does nothing. */
export async function fetchDue(): Promise<number> {
  const m = meet(); if (!m.ready()) return 0;
  const calls = await q(`SELECT e.id::int, e.person_id::int, e.starts_at, e.link FROM events e WHERE e.kind = 'call' AND e.person_id IS NOT NULL AND e.link LIKE 'https://meet.google.com/%' AND COALESCE(e.ends_at, e.starts_at + interval '30 minutes') BETWEEN now() - interval '7 days' AND now() - interval '15 minutes'
    AND NOT EXISTS (SELECT 1 FROM call_transcripts t WHERE t.event_id = e.id) LIMIT 5`);
  let n = 0;
  for (const c of calls) {
    const text = await m.fetchTranscript({ space: String(c.link).split('/').pop()!, start: new Date(c.starts_at).toISOString() }).catch(() => null);
    if (text?.trim()) { await save(c.person_id, null, c.id, clean(text).slice(0, MOST), 'meet', 'Google Meet'); n++; }
  }
  return n;
}
