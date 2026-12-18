import OpenAI, { toFile } from 'openai';
import { q } from './db.js';
import { Fail, json, limit } from './util.js';

/**
 * Speaking instead of typing, wherever Alex talks to the assistant in the admin (src/admin/Mic.tsx): the recording comes here, goes to OpenAI's transcription, and only the words go back.
 * Owner only (app.ts asks requireOwner first), and only from our own pages: a request without our Origin is refused, even with the cookie.
 * The sound is never stored, here or at OpenAI's (the transcription API keeps no files), and neither the words nor the sound are logged. What is counted is the cost, in ai_use.
 */
export const HEAR_MODEL = process.env.HEAR_MODEL?.trim() || 'gpt-transcribe';
/** Vercel refuses a request over 4.5 MB before it gets here, so the cap stays under that and says it in words. Two minutes of speech from the page are well under 1 MB. */
export const MAX_SOUND = 4_000_000, MOST_SECONDS = 120, A_DAY = 300;
/** The kinds a browser records in (Chrome and Firefox webm or ogg, Safari and the iPhone mp4), and what OpenAI reads them as. */
const KINDS: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'video/webm': 'webm', 'video/mp4': 'mp4' };
/** The first bytes have to fit the kind: a file that only says it is sound goes no further. */
const looks = (b: Buffer, ext: string) => ext === 'webm' ? b.readUInt32BE(0) === 0x1a45dfa3 : ext === 'mp4' || ext === 'm4a' ? b.toString('latin1', 4, 8) === 'ftyp' : ext === 'ogg' ? b.toString('latin1', 0, 4) === 'OggS' : ext === 'wav' ? b.toString('latin1', 0, 4) === 'RIFF' : b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
/** $0.0045 a minute (OpenAI's price list, December 2026), in cents. */
const centsFor = (seconds: number) => (Math.max(1, seconds) / 60) * 0.45;

async function read(req: Request): Promise<Buffer> {
  const said = Number(req.headers.get('content-length') ?? 0);
  if (said > MAX_SOUND) throw new Fail(413, 'That recording is too long. Keep it under two minutes.');
  const r = req.body?.getReader(); if (!r) return Buffer.alloc(0);
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await r.read(); if (done) break;
    n += value.length; if (n > MAX_SOUND) { await r.cancel().catch(() => {}); throw new Fail(413, 'That recording is too long. Keep it under two minutes.'); }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

export async function hear(req: Request): Promise<Response> {
  if (req.method !== 'POST') throw new Fail(405, 'Send the recording.');
  // requireOwner lets a request without an Origin through, for tools. Sound comes only from the admin's own pages, and a browser always says where a POST comes from.
  let from = ''; try { from = new URL(req.headers.get('origin') ?? '').host; } catch { /* missing or 'null' */ }
  if (!from || from !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) throw new Fail(403, 'Wrong origin.');
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), ext = KINDS[type];
  if (!ext) throw new Fail(415, 'That kind of recording can’t be read. Try again in Safari or Chrome.');
  const seconds = Number(req.headers.get('x-seconds') ?? 0);
  if (seconds > MOST_SECONDS + 5) throw new Fail(413, 'That recording is too long. Keep it under two minutes.');
  if (!process.env.OPENAI_API_KEY?.trim()) throw new Fail(503, "Speaking needs the OpenAI key. Type instead for now.");
  const sound = await read(req);
  if (sound.length < 64) throw new Fail(400, 'Nothing was recorded. Try again.');
  if (!looks(sound, ext)) throw new Fail(415, 'That kind of recording can’t be read. Try again in Safari or Chrome.');
  // Counted only for what reaches OpenAI. Alex alone uses this, so one count for the day is his.
  await limit('hear:day', A_DAY, 86_400);
  await limit('hear:minute', 20, 60);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY!.trim(), timeout: 30_000, maxRetries: 0 });
  try {
    const r = await client.audio.transcriptions.create({ file: await toFile(sound, `speech.${ext}`, { type }), model: HEAR_MODEL, response_format: 'json', keywords: ['gerz.dev'] });
    const used = (r.usage as { seconds?: number } | undefined)?.seconds ?? (seconds > 0 ? seconds : 30);
    await q(`INSERT INTO ai_use (what, cents) VALUES ('hear', $1)`, [centsFor(Math.min(used, MOST_SECONDS))]).catch(() => {});
    return json({ text: String(r.text ?? '').replace(/\u0000/g, '').trim().slice(0, 8000) });
  } catch (e) {
    // Only the kind of trouble is logged, never what was said.
    if (e instanceof OpenAI.APIConnectionTimeoutError) throw new Fail(504, 'That took too long. Try again, or type instead.');
    if (e instanceof OpenAI.APIError) {
      console.error('hear:', e.status, e.code);
      if (e.status === 401) throw new Fail(503, "The OpenAI key was refused. Check OPENAI_API_KEY.");
      if (e.status === 400) throw new Fail(400, 'That recording couldn’t be read. Try again.');
      if (e.status === 429) throw new Fail(429, 'Too many recordings right now. Try again in a minute.');
      throw new Fail(502, 'Speech to text had a problem. Try again, or type instead.');
    }
    throw new Fail(502, 'Speech to text had a problem. Try again, or type instead.');
  }
}
