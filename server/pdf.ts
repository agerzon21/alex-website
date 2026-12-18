import { deflateSync } from 'node:zlib';

/**
 * A small PDF, written by hand: text in Helvetica and Helvetica Bold, lines and colored boxes, on US Letter pages. Nothing else is needed for an estimate,
 * so there is no package for it: no fonts to ship, nothing to load, a few kilobytes per file, and it runs wherever Node runs (Vercel too).
 * The two fonts are among the 14 every PDF reader has. They know the Western letters of Windows-1252: what isn't among them becomes "?".
 */
type Font = 'R' | 'B';
// Widths of the characters 32 to 126 in thousandths of the size, from Adobe's metrics for Helvetica and Helvetica-Bold.
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
/** Windows-1252 has these in 128 to 159, where Unicode has control characters. */
const WIN: Record<number, number> = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f, 0x2212: 0x2d };
const ODD: Record<number, number> = { 0x85: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x95: 350, 0x96: 556, 0x97: 1000, 0xa0: 278 };
/** The text as the bytes the fonts read. Spaces of every kind are a space, and so are line breaks and tabs. */
export const ansi = (s: string): number[] => [...s.normalize('NFC')].map((ch) => { const c = ch.codePointAt(0)!; return /\s/u.test(ch) ? 32 : c >= 32 && c < 127 ? c : c >= 160 && c <= 255 ? c : WIN[c] ?? 63; });
const width1 = (c: number, f: Font) => (c >= 32 && c <= 126 ? (f === 'B' ? BOLD : REGULAR)[c - 32] : ODD[c] ?? 556);
export const widthOf = (s: string, size: number, f: Font = 'R') => (ansi(s).reduce((t, c) => t + width1(c, f), 0) * size) / 1000;
/** A string for the page: ( ) and \ escaped, everything above 126 as an octal code, so the file itself stays plain ASCII. */
const literal = (s: string) => `(${ansi(s).map((c) => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : String.fromCharCode(c))).join('')})`;
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' '); };
const n = (v: number) => (Math.round(v * 100) / 100).toString();

/** One document. `y` counts from the bottom of the page, as in PDF: write from the top down and lower it. */
export class Doc {
  readonly width = 612; readonly height = 792; readonly margin = 54;
  private pages: string[][] = []; y = 0;
  /** Room kept at the bottom of every page, for the footer. */
  constructor(private foot = 40) { this.page(); }
  get right() { return this.width - this.margin; }
  page() { this.pages.push([]); this.y = this.height - this.margin; }
  /** A new page when less than `h` points are left. */
  need(h: number) { if (this.y - h < this.margin + this.foot) this.page(); }
  private op(s: string, at = this.pages.length - 1) { this.pages[at].push(s); }
  text(x: number, y: number, s: string, o: { size?: number; font?: Font; color?: string; align?: 'left' | 'right' } = {}, at?: number) {
    const size = o.size ?? 10, f = o.font ?? 'R', left = o.align === 'right' ? x - widthOf(s, size, f) : x;
    this.op(`BT /${f === 'B' ? 'F2' : 'F1'} ${size} Tf ${rgb(o.color ?? '#10131c')} rg ${n(left)} ${n(y)} Td ${literal(s)} Tj ET`, at);
  }
  box(x: number, y: number, w: number, h: number, color: string, at?: number) { this.op(`${rgb(color)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`, at); }
  rule(x1: number, x2: number, y: number, color = '#d9dde5', w = 0.6) { this.op(`${rgb(color)} RG ${w} w ${n(x1)} ${n(y)} m ${n(x2)} ${n(y)} l S`); }
  /** Lines of at most `max` points, broken between words. A word longer than a line is broken where it has to be. */
  wrap(s: string, max: number, size: number, f: Font = 'R'): string[] {
    const out: string[] = []; let line = '';
    for (const word of s.replace(/\s+/g, ' ').trim().split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (widthOf(next, size, f) <= max) { line = next; continue; }
      if (line) out.push(line);
      let w = word; while (widthOf(w, size, f) > max) { let k = w.length - 1; while (k > 1 && widthOf(w.slice(0, k), size, f) > max) k--; out.push(w.slice(0, k)); w = w.slice(k); }
      line = w;
    }
    if (line) out.push(line);
    return out;
  }
  /** One line of at most `max` points: a longer text ends in "...". */
  clip(s: string, max: number, size: number, f: Font = 'R'): string {
    const t = s.replace(/\s+/g, ' ').trim();
    if (widthOf(t, size, f) <= max) return t;
    let k = t.length; while (k > 0 && widthOf(`${t.slice(0, k).trimEnd()}...`, size, f) > max) k--;
    return `${t.slice(0, k).trimEnd()}...`;
  }
  /** Writes a paragraph at the current height and lowers it, with new pages as needed. Gives the height used on the last page. */
  para(x: number, s: string, max: number, o: { size?: number; font?: Font; color?: string; lead?: number } = {}) {
    const size = o.size ?? 10, lead = o.lead ?? size * 1.4;
    for (const l of this.wrap(s, max, size, o.font)) { this.need(lead); this.y -= lead; this.text(x, this.y + (lead - size) / 2 + 1, l, o); }
  }
  /** Called for every page once all exist, with its number and the count: for the footer. */
  each(draw: (page: number, of: number) => void) { const was = this.pages.length; for (let i = 0; i < was; i++) { this.at = i; draw(i + 1, was); } this.at = null; }
  private at: number | null = null;
  footText(x: number, y: number, s: string, o: Parameters<Doc['text']>[3] = {}) { this.text(x, y, s, o, this.at ?? undefined); }
  footBox(x: number, y: number, w: number, h: number, color: string) { this.box(x, y, w, h, color, this.at ?? undefined); }

  /** The finished file. `title` shows in the reader's window. */
  bytes(title: string, created = new Date()): Buffer {
    const objects: (string | Buffer)[] = [], add = (o: string | Buffer) => objects.push(o) && objects.length;
    const stamp = `D:${created.toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;
    add('<< /Type /Catalog /Pages 2 0 R >>'); add(''); // The page tree comes once the pages have their numbers.
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    add(`<< /Title ${literal(title)} /Author (Gerz.dev LLC) /Producer (gerz.dev) /CreationDate (${stamp}) >>`);
    const kids = this.pages.map((ops) => {
      const data = deflateSync(Buffer.from(ops.join('\n'), 'latin1')), content = add(Buffer.concat([Buffer.from(`<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n`), data, Buffer.from('\nendstream')]));
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${content} 0 R >>`);
    });
    objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], at: number[] = []; let size = parts[0].length;
    objects.forEach((o, i) => { at.push(size); const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), typeof o === 'string' ? Buffer.from(o, 'latin1') : o, Buffer.from('\nendobj\n')]); parts.push(b); size += b.length; });
    const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${size}\n%%EOF\n`;
    return Buffer.concat([...parts, Buffer.from(xref, 'latin1')]);
  }
}
