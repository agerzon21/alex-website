import { agentReady, draft, learn, siteFacts } from './agent.js';
import { requireOwner, sendCode, signIn, signOut } from './auth.js';
import { one, q } from './db.js';
import { checkDeliveries, confirmationStatus, fromImprovmx, fromResend, lead, receive, sendReply, view } from './mail.js';
import { ads, month, saveMoney, takeAds } from './money.js';
import { report, track } from './stats.js';
import { Fail, isEmail, json, limit, readJson, str, who } from './util.js';

const STAGES = ['new', 'talking', 'quoted', 'won', 'lost'];

async function open(req: Request, path: string, url: URL): Promise<Response | null> {
  if (req.method !== 'POST') return null;
  if (path === 't') return track(req);
  if (path === 'ads') return takeAds(req, url);
  if (path === 'lead') {
    const b = await readJson(req, 12_000), name = str(b.name, 100), email = str(b.email, 254).toLowerCase(), idea = str(b.idea, 5000);
    if (str(b.website, 200) || Number(b.took) < 2500) return json({ ok: true, mail: null }); // Filled in by a robot: a hidden field, or too fast.
    if (!name || (!idea && b.source !== 'card') || !isEmail(email)) throw new Fail(400, 'Please add your idea, your name and a working email.');
    await limit(`lead:${who(req)}`, 5, 3600);
const card = b.source === 'card', note = card ? '\n\n(Sent from the small card: wants to know what it would cost.)' : '';
    const mail = await lead({ name, email, idea: (idea || 'No idea written yet. Ask what they have in mind.') + note, said: idea, phone: str(b.phone, 40), visit: /^[\w-]{16,40}$/.test(b.visit ?? '') ? b.visit : null });
    return json({ ok: true, mail });
  }
  if (path === 'lead/status') { await limit(`status:${who(req)}`, 240, 3600); return json(await confirmationStatus(str((await readJson(req, 500)).id, 80))); }
  if (path === 'sign-in/code') return sendCode(req, str((await readJson(req)).email, 254));
  if (path === 'sign-in') return signIn(req, str((await readJson(req)).code, 12));
  if (path === 'mail/improvmx' || path === 'mail/resend') {
    const body = await req.text(), m = await (path.endsWith('improvmx') ? fromImprovmx : fromResend)(req, body);
    if (m) await receive(m);
    return json({ ok: true });
  }
  return null;
}

async function admin(req: Request, path: string, url: URL): Promise<Response> {
  const [a, id, b] = path.split('/'), n = Number(id), post = req.method === 'POST', body = post ? await readJson(req) : {};
  if (a === 'me') return json({ ok: true, agent: agentReady(), sending: !!process.env.RESEND_API_KEY });
  if (a === 'sign-out' && post) return signOut(req);
  if (a === 'stats') { const days = Number(url.searchParams.get('days')); return json({ ...(await report(days)), ads: await ads(days) }); }
  if (a === 'money') return json(post ? await saveMoney(n || null, body) : await month(url.searchParams.get('month') ?? ''));

  if (a === 'threads' && !id) {
    await checkDeliveries().catch(() => {});
    const folder = ['inbox', 'done', 'junk'].includes(url.searchParams.get('folder') ?? '') ? url.searchParams.get('folder') : 'inbox', find = str(url.searchParams.get('find'), 100);
    const rows = await q(`SELECT t.id, t.subject, t.folder, t.unread, t.channel, t.last_at, p.name, p.email, p.stage, m.body AS last, m.direction, m.status FROM threads t JOIN people p ON p.id = t.person_id
      LEFT JOIN LATERAL (SELECT left(body, 160) AS body, direction, status FROM messages WHERE thread_id = t.id AND NOT headers ? 'robot' ORDER BY created_at DESC LIMIT 1) m ON true
      WHERE ${find ? `(p.name ILIKE $1 OR p.email ILIKE $1 OR t.subject ILIKE $1 OR EXISTS (SELECT 1 FROM messages x WHERE x.thread_id = t.id AND x.body ILIKE $1))` : 't.folder = $1'} ORDER BY t.last_at DESC LIMIT 100`, [find ? `%${find.replace(/[%_\\]/g, '\\$&')}%` : folder]);
    return json({ threads: rows, unread: (await one(`SELECT count(*)::int AS n FROM threads WHERE unread AND folder = 'inbox'`))!.n });
  }
  if (a === 'threads' && n && !b) {
    if (post) {
      if (['inbox', 'done', 'junk'].includes(body.folder)) await q(`UPDATE threads SET folder = $2 WHERE id = $1`, [n, body.folder]);
      if (typeof body.unread === 'boolean') await q(`UPDATE threads SET unread = $2 WHERE id = $1`, [n, body.unread]);
      return json({ ok: true });
    }
    await checkDeliveries().catch(() => {});
    const t = await one(`SELECT t.*, row_to_json(p) AS person FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = $1`, [n]);
    if (!t) throw new Fail(404, 'That conversation is gone.');
    const messages = await q(`SELECT id, direction, from_name, from_email, subject, body, html IS NOT NULL AS rich, status, error, warning, headers ? 'robot' AS robot, created_at FROM messages WHERE thread_id = $1 ORDER BY created_at`, [n]);
    const files = await q(`SELECT a.id, a.message_id, a.name, a.type, a.size, a.data IS NOT NULL AS saved FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.thread_id = $1 AND a.cid IS NULL`, [n]);
    const visit = t.person.visit_id ? await one(`SELECT source, campaign, landing, device, country, seconds, projects, started_at FROM visits WHERE id = $1`, [t.person.visit_id]) : null;
    await q(`UPDATE threads SET unread = false WHERE id = $1`, [n]);
    return json({ ...t, messages, files, visit, draft: (await one(`SELECT id, text, used FROM drafts WHERE thread_id = $1 AND status = 'open' ORDER BY id DESC LIMIT 1`, [n])) ?? null });
  }
  if (a === 'threads' && b === 'draft' && post) return json(await draft(n, str(body.ask, 1000)));
  if (a === 'threads' && b === 'send' && post) {
    const text = str(body.text, 20_000);
    if (!text) throw new Fail(400, 'Write something first.');
    await sendReply(n, text);
    // The email is out; a problem while learning must not look like a problem with sending.
    const learned = await learn(n, text).catch((e) => { console.error('learning failed:', e.message); return []; });
    return json({ ok: true, learned });
  }
  if (a === 'messages' && b === 'view') {
    const m = await one(`SELECT m.id, m.html, (SELECT count(*) FROM messages o WHERE o.thread_id = m.thread_id AND o.direction = 'out')::int AS answered FROM messages m WHERE m.id = $1 AND m.html IS NOT NULL`, [n]);
    if (!m) throw new Fail(404, 'No such email.');
    return json(await view(m, url.searchParams.get('pictures') === '1' || m.answered > 0));
  }
  if (a === 'files' && n) {
    const f = await one(`SELECT name, encode(data, 'base64') AS b64 FROM attachments WHERE id = $1 AND data IS NOT NULL`, [n]);
    if (!f) throw new Fail(404, 'That file was too large to keep. It is still in your Gmail.');
    return new Response(Buffer.from(f.b64, 'base64'), { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'cache-control': 'no-store' } });
  }
  if (a === 'people') {
    if (!id) return json({ people: await q(`SELECT p.*, (SELECT t.id FROM threads t WHERE t.person_id = p.id ORDER BY last_at DESC LIMIT 1) AS thread, v.source, v.campaign FROM people p LEFT JOIN visits v ON v.id = p.visit_id WHERE EXISTS (SELECT 1 FROM threads t WHERE t.person_id = p.id AND t.folder <> 'junk') ORDER BY p.created_at DESC LIMIT 300`) });
    if (post) {
      const money = (v: unknown) => Math.min(10_000_000, Math.max(0, Math.round(Number(v) || 0)));
      if (STAGES.includes(body.stage)) await q(`UPDATE people SET stage = $2::text, won_at = CASE WHEN $2::text = 'won' THEN COALESCE(won_at, now()) ELSE won_at END, ended_at = CASE WHEN $2::text = 'won' THEN NULL WHEN won_at IS NOT NULL THEN COALESCE(ended_at, now()) END WHERE id = $1`, [n, body.stage]);
      if ('one_time' in body) await q(`UPDATE people SET one_time = $2 WHERE id = $1`, [n, money(body.one_time)]);
      if ('monthly' in body) await q(`UPDATE people SET monthly = $2 WHERE id = $1`, [n, money(body.monthly)]);
      if (typeof body.note === 'string') await q(`UPDATE people SET note = $2 WHERE id = $1`, [n, str(body.note, 4000)]);
      return json({ ok: true });
    }
  }
  if (a === 'knowledge') {
    if (!id && !post) {
      const s = (await one(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS sent, avg(kept) FILTER (WHERE status = 'sent')::real AS kept, (SELECT avg(kept) FROM (SELECT kept FROM drafts WHERE status = 'sent' ORDER BY id DESC LIMIT 10) x)::real AS lately FROM drafts`))!;
      return json({ site: siteFacts(), items: await q(`SELECT * FROM knowledge WHERE status <> 'off' ORDER BY status DESC, id DESC`), score: s });
    }
    if (!id && post) { const text = str(body.text, 500), kind = ['fact', 'rule', 'style'].includes(body.kind) ? body.kind : 'fact'; if (!text) throw new Fail(400, 'Write something first.'); return json(await one(`INSERT INTO knowledge (kind, text) VALUES ($1,$2) RETURNING *`, [kind, text])); }
    if (post) { if (['active', 'off'].includes(body.status)) await q(`UPDATE knowledge SET status = $2 WHERE id = $1`, [n, body.status]); if (str(body.text, 500)) await q(`UPDATE knowledge SET text = $2 WHERE id = $1`, [n, str(body.text, 500)]); return json({ ok: true }); }
  }
  throw new Fail(404, 'Not found.');
}

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url), path = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g, '');
  try {
    const r = await open(req, path, url);
    if (r) return r;
    if (!path.startsWith('admin/')) throw new Fail(404, 'Not found.');
    await requireOwner(req);
    return await admin(req, path.slice(6), url);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong on our side. Try again.' }, 500);
  }
}
