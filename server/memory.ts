import type { Line, Memory, Offer, Scope, Sort } from '../src/shared/helper.js';
import { reword } from './clash.js';
import { one, q, type Row } from './db.js';
import { Fail, str } from './util.js';

/**
 * What the assistants remember, in two places that never mix.
 * `client_memory` belongs to one person: every query here names that person, and only their assistant reads it.
 * `knowledge` is the general pool that every assistant reads. Nothing gets in without Alex's yes, and nothing that names a client.
 */
export const known = (personId: number) => q(`SELECT id::int, kind, text, status FROM client_memory WHERE person_id = $1 AND status <> 'off' ORDER BY (status = 'proposed') DESC, id DESC`, [personId]);
/** For a prompt: only what counts. */
export const remembered = async (personId: number) => (await known(personId)).filter((m) => m.status === 'active').map((m) => `- ${m.text}`).join('\n') || '- (nothing yet)';

const SORTS = ['fact', 'rule', 'style'];
export const callName = (p: Row) => String(p.name || p.email).replace(/\s+/g, ' ').trim().slice(0, 80);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Alex's own names. In these texts they mean Alex, whoever else is called that; somebody named Alex Stone is only meant by the full name. */
const OWNER = /^(alex|gerzon|alex gerzon|gerz(\.dev)?)$/i;
/** Who a text names: by full name, first name, company or address. Capitals count, so "will" is a word and "Will" is a person. */
export async function named(text: string): Promise<Row[]> {
  const says = (w: unknown) => typeof w === 'string' && w.trim().length > 2 && !OWNER.test(w.trim()) && new RegExp(`(?<![\\p{L}\\p{N}])${escape(w.trim())}(?![\\p{L}\\p{N}])`, 'u').test(text);
  return (await q(`SELECT id::int, name, email, company FROM people`)).filter((p) => says(p.name) || says(p.name?.trim().split(/\s+/)[0]) || says(p.company) || (p.email && text.toLowerCase().includes(p.email)));
}

type Ref = { type: 'memory'; scope: Scope; id: number; person: number | null };
const table = (s: Scope) => (s === 'client' ? 'client_memory' : 'knowledge');
const row = (ref: Ref) => ref.scope === 'client' ? one(`SELECT id::int, kind, text, status FROM client_memory WHERE id = $1 AND person_id = $2`, [ref.id, ref.person]) : one(`SELECT id::int, kind, text, status FROM knowledge WHERE id = $1`, [ref.id]);
async function add(scope: Scope, personId: number | null, kind: string, text: string, status: string, learned = true, source: string | null = null): Promise<number> {
  const r = scope === 'client' ? await one(`INSERT INTO client_memory (person_id, kind, text, status, source) VALUES ($1,$2,$3,$4,$5) RETURNING id::int`, [personId, kind, text, status, source]) : await one(`INSERT INTO knowledge (kind, text, status, learned) VALUES ($1,$2,$3,$4) RETURNING id::int`, [kind, text, status, learned]);
  return r!.id;
}

/** What an assistant wants to keep. `words` is its proof that Alex said so. */
export interface Wish { text: string; scope: Scope; kind: Sort; words: string }
export const REMEMBER = `"memory" is what is worth remembering for later, at most two items, usually none. Each is one short sentence that makes sense on its own.
- scope "client": about this one client or their project. scope "general": true for Alex's work with everybody, such as a habit, a rule or a price. If it names a client or only makes sense for one, it is "client".
- kind: "fact" for something true, "rule" for what Alex does or never does, "style" for how Alex writes.
- words: if Alex just told you this, copy Alex's exact words. If you noticed it yourself, leave it empty.
- Leave out what is already remembered or stored, and everything that only matters today. Never keep passwords, card or bank details, or anything about somebody's health.`;
export const WISHES = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'scope', 'kind', 'words'], properties: { text: { type: 'string' }, scope: { type: 'string', enum: ['client', 'general'] }, kind: { type: 'string', enum: SORTS }, words: { type: 'string', description: "Alex's exact words, or empty." } } } };
const bare = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/**
 * Sorts what an assistant noticed into the right place. What Alex said about a client counts at once, and only for that client. Everything else waits for a yes:
 * what the assistant noticed by itself, and everything that would count for everybody. Alex's words are checked against what Alex really typed, so an email can't pretend to be Alex.
 */
export async function keep(personId: number | null, wishes: Wish[], said: string, /** Everything waits for Alex's yes, also what Alex said (the assistant under the reply box, aside.ts). */ ask = false): Promise<Ref[]> {
  const out: Ref[] = [];
  for (const w of wishes.slice(0, 3)) {
    const text = str(w.text, 300), kind = SORTS.includes(w.kind) ? w.kind : 'fact', told = bare(w.words ?? '').trim().length > 2 && bare(said).includes(bare(w.words));
    if (!text) continue;
    let scope: Scope = w.scope === 'general' ? 'general' : 'client', person = personId;
    const names = scope === 'general' || personId === null ? await named(text) : [];
    if (names.length) scope = 'client'; // Whatever names a client stays with a client.
    if (scope === 'client' && personId === null) { person = names.length === 1 ? names[0].id : null; if (!person) continue; }
    const twin = scope === 'client' ? await one(`SELECT id::int, status FROM client_memory WHERE person_id = $1 AND lower(text) = lower($2)`, [person, text]) : await one(`SELECT id::int, status FROM knowledge WHERE lower(text) = lower($1)`, [text]);
    if (twin && !(told && scope === 'client' && twin.status !== 'active')) continue; // Known already, or refused. Only Alex's own words bring it back.
    if (twin) { await q(`UPDATE client_memory SET status = $2 WHERE id = $1`, [twin.id, ask ? 'proposed' : 'active']); out.push({ type: 'memory', scope, person, id: twin.id }); continue; }
    out.push({ type: 'memory', scope, person, id: await add(scope, person, kind, text, scope === 'client' && told && !ask ? 'active' : 'proposed', true, told ? 'alex' : 'assistant') });
  }
  return out;
}

/** The offers of a line as Alex sees them: what they say now, wherever they were changed. */
export async function present(l: Row): Promise<Line> {
  const offers: Offer[] = [];
  for (const o of l.offers as (Ref | Extract<Offer, { type: 'action' }>)[]) {
    if (o.type === 'action') { offers.push(o); continue; }
    const m = await row(o), p = o.person ? await one(`SELECT id::int, name, email FROM people WHERE id = $1`, [o.person]) : undefined;
    offers.push({ type: 'memory', memory: m ? { ...(m as Pick<Memory, 'id' | 'kind' | 'text' | 'status'>), scope: o.scope, person: p ? { id: p.id, name: callName(p) } : null } : null });
  }
  return { id: Number(l.id), who: l.who, text: l.text, estimate: l.estimate ?? null, offers, created_at: l.created_at };
}
export const addLine = async (personId: number | null, who: 'me' | 'assistant', text: string, offers: unknown[] = [], estimate: unknown = null) =>
  present((await one(`INSERT INTO talks (person_id, who, text, offers, estimate) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [personId, who, text, JSON.stringify(offers), estimate ? JSON.stringify(estimate) : null]))!);

/** Alex's answer to one offer. Switching moves the memory from one place to the other, so it is never in both. */
export async function settle(lineId: number, n: number, what: string): Promise<Line> {
  const l = await one(`SELECT * FROM talks WHERE id = $1`, [lineId]), o = l?.offers[n];
  if (!l || !o) throw new Fail(404, 'That is gone.');
  if (o.type === 'action') { if (what === 'done') o.done = true; else if (what === 'drop' && !o.done) o.dropped = true; }
  else {
    const m = await row(o);
    if (!m) throw new Fail(404, 'That was removed meanwhile.');
    if (what === 'yes' || what === 'no') await q(`UPDATE ${table(o.scope)} SET status = $2 WHERE id = $1`, [m.id, what === 'yes' ? 'active' : 'off']);
    else if ((what === 'client' || what === 'general') && what !== o.scope) {
      if (what === 'client' && !o.person) throw new Fail(400, 'It is not about one client.');
      if (what === 'general') { const who = await named(m.text); if (who.length) throw new Fail(400, `This names ${callName(who[0])}, so it stays with one client. Teach it on the Assistant page in words that fit everybody.`); }
      // Alex chose the place, but a suggestion still waits for the yes.
      const id = await add(what, o.person, m.kind, m.text, m.status === 'off' ? 'proposed' : m.status);
      await q(`DELETE FROM ${table(o.scope)} WHERE id = $1`, [m.id]);
      o.scope = what; o.id = id;
    }
  }
  return present((await one(`UPDATE talks SET offers = $2 WHERE id = $1 RETURNING *`, [lineId, JSON.stringify(l.offers)]))!);
}

/** Alex writes, corrects or removes what is remembered about one person. */
export async function saveMemory(personId: number, b: Row) {
  if (!(await one(`SELECT 1 FROM people WHERE id = $1`, [personId]))) throw new Fail(404, 'That person is gone.');
  const text = str(b.text, 300), id = Number(b.id) || 0;
  if (!id) { if (!text) throw new Fail(400, 'Write something first.'); await add('client', personId, 'fact', text, 'active', true, 'alex'); }
  else {
    if (['active', 'off'].includes(b.status)) await q(`UPDATE client_memory SET status = $3 WHERE id = $1 AND person_id = $2`, [id, personId, b.status]);
    if (text) await reword(id, personId, text, b.was);
  }
}
