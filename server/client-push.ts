import { one, q, tx, type Row } from './db.js';
import { MAY } from './door.js';
import { deliverClient, keys, pushHost, type Keys, type Note } from './push.js';
import { ON_PAGE, TODAY } from './shapes.js';
import { Fail, limit, str } from './util.js';

/**
 * Notifications on a client's own phone or computer, from their portal as a Home Screen app (public/portal-sw.js, src/portal/push.ts).
 * The same sender and keys as Alex's (push.ts), with tables of their own (client-push-tables.ts): a client never gets what is meant for Alex, Alex's devices never get a client's, and one client never gets another's.
 * As with Alex's, nothing is told from where things happen: after Alex does something in the admin, and now and then, `clientPushes` looks at what is new for each person with a device on, and tells what nobody told them yet.
 * What a locked screen shows is the same few words for everybody ("New reply from us"): never a name, a title, their words or an amount. What it is about they see inside, after signing in.
 * Quiet hours: nothing rings between 9 pm and 8 am where the device is. What came then rings in the morning.
 */

/** A few words each. The client's portal says the rest. `ready` is what the portal calls it ("Being checked"): the worker sets it before Alex has looked, so it never says there is something to look at yet. */
export const SAYS = {
  message: 'New message from us', reply: 'New reply from us', update: 'An update is ready to try',
  working: 'We started on your request', ready: 'Your change is being checked', live: 'Your change is live', done: 'Your change is done', answered: 'We answered your request', declined: 'News about your request',
  proposal: 'A proposal is ready for you', open: 'You can pay now', payment: 'A new payment is open', soon: 'A payment is due soon', today: 'A payment is due today',
  thing: 'Something new is ready for you', file: 'A new file from us', launch: 'Your project is live', many: 'News in your project',
} as const;
const BODY = 'Tap to see it.', MOST = 5, WINDOW = 16 * 3600_000, QUIET = { from: 21, to: 8 }, EACH = 3;

interface Thing { person: number; key: string; tag: string; go: string; title: string }
const STATUS: Record<string, keyof typeof SAYS> = { working: 'working', ready: 'ready', live: 'live', answered: 'answered', declined: 'declined' };

/** What happened for these people since then. Every query names the people, so nobody's news goes to anybody else. Within one tag, what comes last wins: so a reply beats the status it came with. */
async function happened(people: number[], since: Date): Promise<Thing[]> {
  const out: Thing[] = [], at = since.toISOString(), mine = `p.person_id = ANY($1)`;
  for (const r of await q(`SELECT p.person_id::int AS person, r.id::int, r.status, p.phase FROM requests r JOIN projects p ON p.id = r.project_id WHERE ${mine} AND r."by" = 'client' AND r.status <> 'new' AND r.updated_at > $2 ORDER BY r.id`, [people, at]))
    if (STATUS[r.status]) out.push({ person: r.person, key: `r:${r.id}:${r.status}`, tag: `request-${r.id}`, go: `#changes/${r.id}`, title: SAYS[r.status === 'live' && r.phase !== 'live' ? 'done' : STATUS[r.status]] }); // Before the site itself is live, the email says "Your change is done. You'll see it when the site goes live": so does the push.
  for (const n of await q(`SELECT p.person_id::int AS person, n.id::int, n.request_id::int AS request, n.is_update FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id
      WHERE ${mine} AND r."by" = 'client' AND n.visible AND NOT n.draft AND n.who IN ('me','agent') AND n.created_at > $2 ORDER BY n.id`, [people, at]))
    out.push({ person: n.person, key: `n:${n.id}`, tag: `request-${n.request}`, go: `#changes/${n.request}`, title: n.is_update ? SAYS.update : SAYS.reply });
  // Not while it is still being sent: a look started by another press meanwhile would ring for an email that may yet fail. Once sent, the look after Alex's own press rings for it.
  for (const m of await q(`SELECT t.person_id::int AS person, m.id::int FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = ANY($1) AND ${ON_PAGE()} AND m.direction = 'out' AND m.status <> 'sending' AND m.created_at > $2 ORDER BY m.id`, [people, at]))
    out.push({ person: m.person, key: `m:${m.id}`, tag: 'messages', go: '#messages', title: SAYS.message });
  for (const o of await q(`SELECT o.person_id::int AS person, o.id::int, o.sent_at FROM proposals o WHERE o.person_id = ANY($1) AND o.status = 'sent' AND o.sent_at > $2 ORDER BY o.id`, [people, at]))
    out.push({ person: o.person, key: `p:${o.id}:${+new Date(o.sent_at)}`, tag: `proposal-${o.id}`, go: `#proposal/${o.id}`, title: SAYS.proposal });
  // Payments: Alex opened them, a new one is open (not the deposit their own yes just made), or one is due within three days, and once more on the day itself (its own key: with one key the day's push could never ring after "due soon"). Never while a card payment is on its way.
  for (const h of await q(`SELECT h.id::int AS person, h.pay_opened_at FROM people h WHERE h.id = ANY($1) AND NOT h.pay_soon AND h.pay_opened_at > $2`, [people, at]))
    out.push({ person: h.person, key: `po:${+new Date(h.pay_opened_at)}`, tag: 'payments', go: '#payments', title: SAYS.open });
  const open = `y.paid_on IS NULL AND y.stripe_pi IS NULL AND NOT y.monthly AND NOT h.pay_soon AND p.phase NOT IN ('paused','ended')` /* A paused project asks for nothing, as the email that opens payments (platform.ts opened) leaves it out. */, pays = `FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id WHERE ${mine} AND ${open}`;
  for (const y of await q(`SELECT p.person_id::int AS person, y.id::int ${pays} AND y.due_on IS NOT NULL AND y.created_at > $2
      AND NOT EXISTS (SELECT 1 FROM proposals o WHERE o.person_id = p.person_id AND o.status = 'accepted' AND o.answered_at BETWEEN y.created_at - interval '5 minutes' AND y.created_at + interval '1 minute') ORDER BY y.id`, [people, at]))
    out.push({ person: y.person, key: `y:${y.id}`, tag: 'payments', go: '#payments', title: SAYS.payment });
  for (const y of await q(`SELECT p.person_id::int AS person, y.id::int, y.due_on::text, y.due_on = ${TODAY} AS today ${pays} AND y.due_on BETWEEN ${TODAY} AND ${TODAY} + 3 ORDER BY y.due_on, y.id`, [people]))
    out.push({ person: y.person, key: `yd:${y.id}:${y.due_on}:${y.today ? 'today' : 'soon'}`, tag: 'payments', go: '#payments', title: y.today ? SAYS.today : SAYS.soon });
  // Handed over, and live: states without a moment of their own. What was there before notifications were turned on was claimed then (`baseline`), so only what is new rings.
  for (const d of await q(`SELECT p.person_id::int AS person, d.id::int, d.kind FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE ${mine} AND d.status = 'ready' ORDER BY d.id`, [people]))
    out.push({ person: d.person, key: `d:${d.id}`, tag: 'yours', go: '#yours', title: d.kind === 'file' ? SAYS.file : SAYS.thing });
  for (const p of await q(`SELECT p.person_id::int AS person, p.id::int FROM projects p WHERE ${mine} AND p.phase = 'live' ORDER BY p.id`, [people]))
    out.push({ person: p.person, key: `l:${p.id}`, tag: `launch-${p.id}`, go: '#', title: SAYS.launch });
  return out;
}

/** One notification per tag, the last thing in it. More than a few at once become one that only counts. */
function compose(fresh: Thing[]): Note[] {
  const byTag = new Map<string, Thing>(); for (const t of fresh) { byTag.delete(t.tag); byTag.set(t.tag, t); }
  const all = [...byTag.values()], note = (title: string, tag: string, go: string): Note => ({ title, body: BODY, tag: `c-${tag}`.slice(0, 60), go, renotify: true, urgent: false, ttl: 86_400 });
  return all.length > EACH ? [note(SAYS.many, 'many', '#')] : all.map((t) => note(t.title, t.tag, t.go));
}

/** The device's own hour. A zone that isn't one counts as New York. */
const zoneOf = (v: unknown) => { const z = str(v, 64); try { if (/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(z)) { new Intl.DateTimeFormat('en-US', { timeZone: z }); return z; } } catch { /* not a zone */ } return 'America/New_York'; };
const asleep = (now: Date, zone: string) => { const h = Number(now.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: zoneOf(zone) })); return h >= QUIET.from || h < QUIET.to; };

/** Looks at what is new for each person with a device on, and tells it to that person's devices only. Each thing is claimed for that person first, so it comes once. */
export async function clientScan(now = new Date()) {
  const k = keys(); if (!k) return;
  // Only people who may still sign in (MAY): taking access away stops their notifications at once, also before their rows are gone.
  const devices = await q(`SELECT d.id, d.person_id::int AS person, d.endpoint, d.p256dh, d.auth, d.zone FROM client_push_devices d JOIN people h ON h.id = d.person_id WHERE d.vapid = $1 AND ${MAY} ORDER BY d.id`, [k.pub]);
  const awake = devices.filter((d) => pushHost(d.endpoint) && !asleep(now, d.zone)), people = [...new Set(awake.map((d) => d.person as number))];
  if (Math.random() < 0.05) await q(`DELETE FROM client_push_sent WHERE at < now() - interval '30 days' AND key !~ '^(d|l):'`);
  if (!people.length) return;
  const all = await happened(people, new Date(+now - WINDOW));
  for (const person of people) {
    const mine = all.filter((t) => t.person === person); if (!mine.length) continue;
    const claimed = new Set((await q(`INSERT INTO client_push_sent (person_id, key) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING RETURNING key`, [person, mine.map((t) => t.key)])).map((r) => r.key as string));
    const notes = compose(mine.filter((t) => claimed.has(t.key))); if (!notes.length) continue;
    await Promise.all(awake.filter((d) => d.person === person).map(async (d) => { for (const n of notes) await deliverClient(d, n, k); }));
  }
}
/** Everything that is there now counts as told: turning notifications on never rings for what they have seen already. */
async function baseline(person: number) {
  const now = (await happened([person], new Date(Date.now() - WINDOW - 3600_000))).map((t) => t.key);
  if (now.length) await q(`INSERT INTO client_push_sent (person_id, key) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [person, now]);
}

let busy: Promise<void> | null = null, again = false, looked = 0;
/** Tells what is new. A call while one runs makes it look once more afterwards. Never throws. */
export function clientPushes(): Promise<void> {
  if (!keys()) return Promise.resolve();
  if (busy) { again = true; return busy; }
  busy = (async () => { do { again = false; await clientScan().catch(() => console.error('a push failed')); } while (again); })().finally(() => { busy = null; });
  return busy;
}
const DOES = /^(admin\/.+|worker\/report)$/, LOOKS = /^(t|ads|watch|trouble)$/;
/** For app.ts, after every call that was let in: what Alex (or his worker) just did is told at once; visits and the hourly look every ten minutes, for what waited for the morning or became due. */
export function clientPushAfter(req: Request, status: number): Promise<void> {
  if (!keys() || status >= 400) return Promise.resolve();
  const url = new URL(req.url), path = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g, ''); // As in app.ts.
  if (req.method === 'POST' && DOES.test(path)) return clientPushes();
  if (LOOKS.test(path) && Date.now() - looked > 600_000) { looked = Date.now(); return clientPushes(); }
  return Promise.resolve();
}

/* ---------- The portal: portal/push ---------- */
const device = (v: unknown) => { const d = str(v, 64); return /^[\w-]{16,64}$/.test(d) ? d : ''; };
const bytes = (s: unknown, n: number, first?: number) => typeof s === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(s) && Buffer.from(s, 'base64url').length === n && (first === undefined || Buffer.from(s, 'base64url')[0] === first);
async function page(k: Keys, person: number, me: string) {
  const d = me ? await one(`SELECT 1 FROM client_push_devices WHERE person_id = $1 AND device = $2 AND vapid = $3`, [person, me, k.pub]) : undefined;
  return { ready: true, key: k.pub, on: !!d };
}
/** GET portal/push?device=: whether this device gets notifications. POST subscribe, remove. Only the signed-in client, for their own devices: portal.ts calls it after requireClient. Without keys, there is nothing here. */
export async function clientPush(person: number, what: string, post: boolean, b: Row, url: URL) {
  const k = keys(); if (!k) throw new Fail(404, "That isn't here.");
  const me = device(post ? b.device : url.searchParams.get('device'));
  if (!post && !what) return page(k, person, me);
  // Far above any real use (turned on once, again when the browser changes its address), like portal.ts pace: turning it on and off in a loop can't keep the database busy.
  if (post) await limit(`portal:push:${person}`, 60, 3600).catch((e) => { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; });
  if (post && what === 'subscribe') {
    const sub = b.subscription && typeof b.subscription === 'object' ? b.subscription : {}, endpoint = sub.endpoint, p256dh = sub.keys?.p256dh, auth = sub.keys?.auth;
    if (!me) throw new Fail(400, 'This device has no name yet. Load the page again.');
    if (!pushHost(endpoint)) throw new Fail(400, "This browser can't get notifications from us. Try Safari on an iPhone, or Chrome.");
    if (!bytes(p256dh, 65, 4) || !bytes(auth, 16)) throw new Fail(400, "This browser's keys could not be read. Load the page again.");
    const name = str(b.name, 60).replace(/[^\p{L}\p{N} ,.'()-]/gu, '') || 'A device', zone = zoneOf(b.zone);
    await tx(async () => {
      await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`client_push:${person}`]);
      // Alex's own devices are another list (push.ts). An address that is on it is never a client's too.
      if (await one(`SELECT 1 FROM push_devices WHERE endpoint = $1`, [endpoint])) throw new Fail(409, 'This browser gets the admin\'s notifications. Use another browser for your project.');
      const n = (await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE device <> $2 AND endpoint <> $3)::int AS others FROM client_push_devices WHERE person_id = $1`, [person, me, endpoint]))!;
      if (n.others >= MOST) throw new Fail(409, `${MOST} of your devices get notifications already. Turn them off on one of them first.`);
      if (!n.n) await baseline(person);
      // One address, one person: the last who turned it on. Somebody else who signed in on this browser before gets nothing here any more.
      await q(`DELETE FROM client_push_devices WHERE endpoint = $1 AND NOT (person_id = $2 AND device = $3)`, [endpoint, person, me]);
      await q(`INSERT INTO client_push_devices (person_id, device, endpoint, p256dh, auth, vapid, name, zone) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (person_id, device) DO UPDATE SET endpoint = EXCLUDED.endpoint, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, vapid = EXCLUDED.vapid, name = EXCLUDED.name, zone = EXCLUDED.zone, failed = 0`,
      [person, me, endpoint, Buffer.from(p256dh, 'base64url').toString('base64url'), Buffer.from(auth, 'base64url').toString('base64url'), k.pub, name, zone]);
    });
    return page(k, person, me);
  }
  if (post && what === 'remove') {
    if (!me) throw new Fail(400, 'Which device?');
    await q(`DELETE FROM client_push_devices WHERE person_id = $1 AND device = $2`, [person, me]);
    return page(k, person, me);
  }
  throw new Fail(404, "That isn't here.");
}
/** Signing out on a device: it stops getting this person's notifications. */
export async function forgetDevice(person: number, v: unknown) {
  const me = device(v); if (me) await q(`DELETE FROM client_push_devices WHERE person_id = $1 AND device = $2`, [person, me]);
}
