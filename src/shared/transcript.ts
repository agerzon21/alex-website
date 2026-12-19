/**
 * The words of a call as plain text, for server/transcripts.ts and the call sheet: WebVTT read into "Name: words" lines, and a long transcript trimmed for a prompt with a note.
 * Free of imports, so the tests and the prompt builders can use it as it is.
 */
export const clean = (s: string) => s.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
export const entities = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Math.min(0x10ffff, Number(d)))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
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
