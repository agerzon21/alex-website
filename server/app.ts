import { accessAdmin } from './access.js';
import { inputDocsAdmin } from './inputdocs.js';
import { agentReady, assist, file, learn, siteFacts } from './agent.js';
import { newest, publish } from './agreement.js';
import { newestCare, publishCare } from './careterms.js';
import { careDraft } from '../src/shared/careterms.js';
import { keepOwner, owners, rememberOwner, requireOwner, sendCode, signIn, signOut, signOutEverywhere } from './auth.js';
import { backup, projectZip } from './backup.js';
import { brief, news } from './build.js';
import { handoff, prompt, saveUpdate } from './loop.js';
import { careRoute } from './care.js';
import { reword } from './clash.js';
import { clickOf, google, inquiries, LIST } from './clicks.js';
import { inTurn, one, q, readingOnly, readOnly, tx } from './db.js';
import { agentKeysAdmin, agentShaped, bearer, letAgentIn, tooMany } from './agentkeys.js';
import { aside } from './aside.js';
import { helper } from './helper.js';
import { hear } from './hear.js';
import { landing } from './landing.js';
import { googleLead } from './leadform.js';
import { allSamples, samples } from './samples.js';
import { allTaught, taught } from './taught.js';
import { later } from './later.js';
import { checkDeliveries, confirmationStatus, fromImprovmx, fromResend, leadAnyway, LOST, newer, receive, sendReply, tryLead, view } from './mail.js';
import { ads, month, saveMoney, takeAds, year } from './money.js';
import { owed } from './owed.js';
import { costs, integrations, saveOther, setPrice } from './costs.js';
import { deadlinesAdmin } from './deadlines.js';
import { connections } from './connections.js';
import { talk } from './talk.js';
import { booking, bookingAdmin, busyEvents, tick } from './booking.js';
import { transcripts } from './transcripts.js';
import { tax } from './tax.js';
import { platform } from './platform.js';
import { estimates } from './estimates.js';
import { AFTER, afterCall } from './callflow.js';
import { asClient, portal } from './portal.js';
import { idOf, MAX_BODY, MAX_FILE, PICTURE, sendFile, SOUND } from './shapes.js';
import { live, recent, report, track } from './stats.js';
import { mine } from './checks.js';
import { bing, takeBing } from './bing.js';
import { adBudget } from './adbudget.js';
import { forgetLedger, ledger } from './ledger.js';
import { syncCosts } from './providers.js';
import { readSearch, searches } from './search-console.js';
import { cameFrom, channels } from './channels.js';
import { adsReport, yesterday } from './adsreport.js';
import { spend } from './spend.js';
import { beforePayment, beforeTax, cardState, openCards } from './stripe.js';
import { payWays } from './ways.js';
import { Fail, isCheck, isEmail, json, limit, readJson, str, tally, UNREF, who } from './util.js';
import { emailProblem, phoneOf } from '../src/shared/typed.js';
import { byGoogle, hourly, light, noticed, trouble, waiting, wasDark, watch, watching } from './watch.js';
import { KINDS, ORIGINS } from '../src/shared/inbox.js';
import { sawSpam, sortOld } from './sort.js';
import { CHANNEL as CHANNEL_OF, joinedBy, likely, loose, sameAs, timeline } from './same.js';
import { autoDrafts, mind, notice, prep, suggest } from './mind.js';
import { line, lineAdmin } from './line.js';
import { chatOf, sendChat, type Channel } from './chat.js';
import * as instagram from './instagram.js';
import * as whatsapp from './whatsapp.js';
import { sweep, worker, workerReport } from './worker.js';
import { pushAdmin, pushAfter, pushes } from './push.js';
import { answered } from './clocks.js';
import { clientPushAfter, clientPushes } from './client-push.js';
import { review } from './review.js';
import { reviewsAdmin, shown } from './reviews.js';
import { signedCopy } from './signed.js';
import { where } from './where.js';
import { secretAdmin } from './secretbox.js';
import { offsiteNow } from './offsite.js';

const CHANNEL: Record<string, Channel | undefined> = { whatsapp: whatsapp.WA, instagram: instagram.IG };

async function open(req: Request, path: string, url: URL): Promise<Response | null> {
  if (path === LIST && req.method !== 'POST') return inquiries(req);
  if (path.startsWith('instagram/') && /^(GET|HEAD)$/.test(req.method)) return instagram.photo(path.slice(10));
  if (req.method === 'HEAD') return new Response(null, { status: 405 });
  if (path === 'watch' && req.method === 'GET') return watch();
  // A message on any channel gets a draft in the background (mind.ts). Only Alex sends it.
  if (path === 'whatsapp' || path === 'instagram') { const r = await (path === 'whatsapp' ? whatsapp.whatsapp : instagram.instagram)(req, url); if (r?.ok && req.method === 'POST') await later(autoDrafts()); return r; } // Only for what Meta signed: a stranger's POST starts no work.
  if (path.startsWith('line/')) return line(req, path.slice(5));
  if (path === 'reviews' && req.method === 'GET') return json(await shown()); // Approved reviews only, for the build of gerz.dev/reviews (reviews.ts).
  if (path === 'where' && req.method === 'GET') return where(req); // The visitor's US state for a few words on the pages, never stored (where.ts).
  // Booking a free call (booking.ts): the free times for anybody, and the reminders for Vercel's cron and anybody else, which say nothing.
  if (path === 'book/slots' && req.method === 'GET') return booking(req, path);
  if (path === 'tick' && req.method === 'GET') { await later(tick().catch((e) => noticed(e, path)), 50_000); return json({ ok: true }); }
  // Vercel's crons at 13:00 UTC (8 am in New York in winter, 9 in summer) and 16:00 UTC (8 am in California in winter; Central and Mountain are awake by then too):
  // what quiet hours held overnight rings now, on a client's phone (client-push.ts) and Alex's (push.ts),
  // also on a morning with no visits, no ads and no presses in the admin. Not through the ten-minute pause of the looks after a visit: one at 7:55 found everybody asleep. Says nothing, at most once a minute.
  if (path === 'morning' && req.method === 'GET') { if ((await tally('morning', 60)) === 1) await Promise.all([clientPushes(), pushes()]); return json({ ok: true }); }
  if (req.method !== 'POST') return null;
  if (path === 'trouble') return trouble(req);
  if (path === 'offsite') return offsiteNow(req); // A backup outside the host now (offsite.ts). Only with OFFSITE_TOKEN; otherwise it answers like any unknown address.
  if (path === 'book' || path.startsWith('book/')) return booking(req, path);
  if (path === 'review' || path === 'review/status') return review(req, path); // The free website review (review.ts).
  if (path === 'google/leads') { const r = await googleLead(req, (e) => noticed(e, path)); if (r.ok) await later(autoDrafts()); return r; }
  if (path === 't') { const r = await track(req); await later(hourly(true)); await later(tick()); return r; }
  // Comes every hour while ads run, so it also looks whether everything works and who waits. The script writes to Alex by itself what our own emails can't say.
  if (path === 'ads/bing') return takeBing(req, url); // Once a day from the script in Microsoft Advertising (bing.ts).
  if (path === 'ads') { const r = await takeAds(req, url), all = hourly().then(() => waiting()); await later(all); await later(tick()); await later(sortOld().catch((e) => console.error('inbox sort:', e.message)).then(() => autoDrafts())); /* A fault in the sorting never stops the hour's draft. */ /* And every hour a draft for what came in while another was being written. */ if (!url.searchParams.has('mail')) return r; await Promise.race([all.catch(() => {}), new Promise((ok) => setTimeout(ok, 40_000))]); return json({ ok: true, tell: await byGoogle() }); }
  if (path === 'lead') {
    const b = await readJson(req, 12_000); if (isCheck(b.check)) return json({ ok: true, check: await tryLead() });
    const name = str(b.name, 100), email = str(b.email, 254).toLowerCase(), idea = str(b.idea, 5000);
    // Filled in by a robot: too fast, or no time at all. A hidden field that is filled in speaks for one too, but some password managers do that for people, so those ideas go to Junk.
    const trap = !!str(b.website, 200), thanks = { ok: true, mail: null, refused: false };
    if (!(typeof b.took === 'number' && b.took >= 2500) || (trap && !isEmail(email))) return json(thanks);
    const card = b.source === 'card'; // The small card asks for no name. What it sends as one is the start of the address.
    const book = card && b.book === true; // The same two fields on the first screen of the page for ads, whose button says "Book your free consultation" (Quick.tsx).
    // The same checks as on the page (src/shared/typed.ts), for pages that are older or not a browser. An empty phone is fine: it is optional.
    const wrong = email && emailProblem(email), tel = phoneOf(str(b.phone, 40));
    if ((!card && (!name || !idea)) || !isEmail(email)) throw new Fail(400, wrong || 'Please add your idea, your name and a working email.');
    if (wrong) throw new Fail(400, wrong);
    if (tel.error) throw new Fail(400, `Your phone number: ${tel.error}`);
    const note = [book ? `Sent from the short form on the page for ads, whose button says "Book your free consultation".${idea ? '' : ' No idea written yet. Ask what they have in mind.'}` : card ? `Sent from the small card: wants to know what it would cost.${idea ? '' : ' No idea written yet. Ask what they have in mind.'}` : '', trap ? 'It is in Junk and got no confirmation, because a hidden field was filled in. Robots do that, and some password managers.' : ''].filter(Boolean).join(' ');
    const r = json({ ok: true, ...(await leadAnyway(who(req), { name: card ? '' : name, email, said: idea, note, trap, key: /^[\w-]{16,64}$/.test(b.key ?? '') ? String(b.key) : '', was: /^[\w-]{16,64}$/.test(b.was?.key ?? '') && isEmail(str(b.was?.email, 254).toLowerCase()) ? { key: String(b.was.key), email: str(b.was.email, 254).toLowerCase() } : undefined, campaign: str(b.campaign, 60).replace(/[^\p{L}\p{N} _-]/gu, ''), came: { source: str(b.came?.source, 40), click: str(b.came?.click, 10) }, click: clickOf(req, b.came?.ad), phone: tel.phone, visit: /^[\w-]{16,40}$/.test(b.visit ?? '') ? b.visit : null, book }, (e) => noticed(e, path))) });
    await later(autoDrafts());
    return r;
  }
  if (path === 'lead/status') { await limit(`status:${who(req)}`, 240, 3600); return json(await confirmationStatus(str((await readJson(req, 500)).id, 80))); }
  if (path === 'sign-in/code') return sendCode(req, str((await readJson(req)).email, 254));
  if (path === 'sign-in') return signIn(req, str((await readJson(req)).code, 30));
  if (path === 'worker/report') return workerReport(req);
  if (path === 'mail/improvmx' || path === 'mail/resend') {
    const body = await req.text(), m = await (path.endsWith('improvmx') ? fromImprovmx : fromResend)(req, body);
    if (m) { await receive(m); await later(autoDrafts()); }
    return json({ ok: true });
  }
  return null;
}

/** A photo for a chat. WhatsApp and Instagram take these two kinds. */
function photoOf(v: any) {
  if (!v) return undefined;
  const data = Buffer.from(typeof v.data === 'string' ? v.data : '', 'base64'), type = data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg' : data.subarray(1, 4).toString() === 'PNG' ? 'image/png' : '';
  if (!type) throw new Fail(400, 'That photo could not be read. Send it as JPG or PNG.');
  if (data.length > MAX_FILE) throw new Fail(413, 'That photo is larger than 3 MB.');
  return { name: type === 'image/png' ? 'Photo.png' : 'Photo.jpg', type, data };
}

async function admin(req: Request, path: string, url: URL): Promise<Response> {
  // An agent key reads only (agentkeys.ts): what would change something in passing is left out below, and Postgres refuses any write.
  const [a, id, b] = path.split('/'), n = Number(id), post = req.method === 'POST', ro = readingOnly(), body = post ? await readJson(req, (a === 'projects' && b === 'files') || (a === 'threads' && b === 'send') || a === 'transcripts' || (a === 'inputdocs' && b === 'images') ? MAX_BODY : a === 'inputdocs' ? 400_000 : 100_000) : {};
  // Asked whenever the admin opens: the moment to keep a session that is used (auth.ts). One cookie per answer: a lasting token that is missing comes with the next one.
  if (a === 'me') { const kept = await keepOwner(req); return json({ ok: true, emails: owners(), agent: agentReady(), sending: !!process.env.RESEND_API_KEY, whatsapp: whatsapp.stage(), instagram: instagram.stage() }, 200, kept ? { 'set-cookie': kept } : await rememberOwner(req)); }
  if (a === 'sign-out' && post) return signOut(req);
  if (a === 'sign-out-everywhere' && post) return signOutEverywhere();
  if (a === 'push') return json(await pushAdmin(id ?? '', post, body, url)); // Notifications on Alex's devices (push.ts).
  if (a === 'clock' && post && !id) return json(await answered(body)); // "Answered": stops the 24-hour clock of a client on care (clocks.ts).
  if (a === 'watch') return json(await watching(post));
  if (a === 'care' && n) return json(await careRoute(n, b, post, body));
  if (a === 'line' && n) return json(await lineAdmin(n, b, post, body));
  if (a === 'access') return json(await accessAdmin(path.slice(7), post, body));
  if (a === 'inputdocs') { const r = await inputDocsAdmin(path.slice(10), post, body); return r instanceof Response ? r : json(r); } // Check-ins for clients (inputdocs.ts). An agent key reads two of its pages (agentkeys.ts).
  if (a === 'agent-keys') return json(await agentKeysAdmin(idOf(id ?? ''), b, post, body)); // Read-only keys for agents (agentkeys.ts). Never open to a key itself.
  if (a === 'secretbox') return json(await secretAdmin(path.slice(10), post, body, url)); // Logins clients sent, sealed for Alex's key (secretbox.ts). Never an agent key's page.
  if (a === 'reviews' && !b && (post ? !!id : !id)) return json(await reviewsAdmin(idOf(id ?? ''), post, body));
  if (a === 'backup' && !post) return backup(url);
  if (a === 'whatsapp' && !post && whatsapp.stage()) return json(await whatsapp.status());
  if (a === 'instagram' && !post && instagram.stage()) return json(await instagram.status());
  if (a === 'landing' && !id) return json(await landing(post, body));
  if (a === 'google') return json(await google(post ? body : null));
  if (a === 'search') { if (post) { await limit('search:now', 6, 3600); await readSearch({ now: true }); } return json(await searches(Number(url.searchParams.get('days')))); } // Google Search Console (search-console.ts).
  if (a === 'bing') return json(await bing(post ? body : null)); // Microsoft Ads: its numbers and the free credit (bing.ts).
  if (a === 'adbudget') return json(await adBudget(post ? body : null)); // The ad budget on Costs: plans and free credits, only in this admin (adbudget.ts).
  if (a === 'mine' && post) return json(await mine(body.visitor)); // This browser opened the admin: its visits are Alex's own (checks.ts).
  if (a === 'stats' && id === 'now') return json(await live());
  if (a === 'stats' && id === 'visits') return json(await recent(Number(url.searchParams.get('days')), url.searchParams.get('who') ?? '', Number(url.searchParams.get('n'))));
  if (a === 'spend') return json(await spend(url.searchParams.get('week'), post ? body : null));
  // days: a number of days, or 'month' for this month so far.
  if (a === 'adsreport') return json(id === 'yesterday' ? await yesterday() : await adsReport(url.searchParams.get('days') === 'month' ? 'month' : Number(url.searchParams.get('days')), url.searchParams.get('touch') === 'last' ? 'last' : 'first'));
  if (a === 'channels') return json(await channels(url.searchParams.get('days') === 'month' ? 'month' : Number(url.searchParams.get('days')), url.searchParams.get('touch') === 'last' ? 'last' : 'first', { tests: url.searchParams.has('tests') }));
  if (a === 'stats') { const days = Number(url.searchParams.get('days')); return json({ ...(await report(days)), ads: await ads(days) }); }
  if (a === 'costs' && id === 'other' && post) return json(await saveOther(idOf(b) || null, body)); // Other and temporary costs (costs.ts).
  if (a === 'costs') return json(post ? await setPrice(body) : await costs());
  if (a === 'integrations') return json(await integrations());
  if (a === 'deadlines' && !id) return json(await deadlinesAdmin(post, body)); // The business's own tax and filing dates (deadlines.ts).
  if (a === 'connections' && !post) return json(await connections()); // Yes and no, times and counts only (connections.ts).
  if (a === 'money' && id === 'overview' && !post) return json(await ledger(url.searchParams.get('fresh') === '1')); // Spend vs make, on top of Money and small on Today (ledger.ts), kept for three minutes.
  // "Sync now": asks each provider whose key is set (providers.ts), as the daily check does. Alex only: a POST, which an agent's key never opens. What comes back names no key.
  if (a === 'money' && id === 'sync' && post && !ro) { await limit('money:sync', 12, 3600); const r = await syncCosts(); await forgetLedger(); return json({ ok: true, providers: r }); }
  if (a === 'money') return json(post ? await saveMoney(n || null, body) : id === 'year' ? await year(url.searchParams.get('year') ?? '') : { ...(await month(url.searchParams.get('month') ?? '')), owed: await owed() }); // What is owed is now, whichever month is shown.

  if (a === 'tax' && post) await beforeTax();
  if (a === 'tax') return json(await tax(post ? body : null));
  if (a === 'talk') return json(await talk(post ? body : null));
  if (a === 'signed' && idOf(id) && !b && !post) return json(await signedCopy(idOf(id)), 200, { 'x-robots-tag': 'noindex, nofollow' });
  if (a === 'booking' || a === 'busy') return json(await bookingAdmin(a, id, b, post, body)); // Booking hours, the week, busy times (booking.ts).
  if (a === 'transcripts') return json(await transcripts(id, b, post, body, url)); // The words of a call, for Alex alone (transcripts.ts).
  if (a === 'events' && !id && !post) { const r = await platform(req, path, url, body); if (!r) throw new Fail(404, 'Not found.'); const j = await r.json() as { events: unknown[] }; return json({ events: [...j.events, ...(await busyEvents(url.searchParams.get('from') ?? '', url.searchParams.get('to') ?? '').catch(() => []))] }); } // Alex's busy times stand in the calendar too.
  if (a === 'agreement') return json({ agreement: (post ? await publish(body) : await newest()) ?? null, cards: cardState() });
  if (a === 'care-terms' && !id) return json({ terms: (post ? await publishCare(body) : await newestCare()) ?? null, ...(post ? {} : { draft: careDraft() }) }); // The Care terms (careterms.ts).
  if (a === 'ways' && !id) return json(await payWays(post ? body : null));
  if (a === 'payments' && post) await beforePayment(n, body, b === 'remove');
  if (a === 'worker') return json(await worker(n, b, post, body));
  if (!post && !ro && (a === 'requests' || a === 'today')) await sweep().catch((e) => console.error('worker:', e.message));
  if (a === 'projects' && idOf(id) && b === 'files' && !post) return projectZip(idOf(id), url.searchParams.get('name'));
  if (a === 'projects' && idOf(id) && (post ? b === 'news' : b === 'brief')) return json(await (post ? news(n, body) : brief(n)));
  // The loop with Claude Code on one request (loop.ts): the prompt to take there, the handoff that comes back, and the update made from it.
  if (a === 'requests' && idOf(id) && (post ? b === 'handoff' || b === 'update' : b === 'prompt')) return json(await (!post ? prompt(n) : b === 'handoff' ? handoff(n, body) : saveUpdate(n, body)));
  if (a === 'people' && n && !post && b === 'same') return json(await sameAs(n));
  if (a === 'people' && n && !post && b === 'timeline') return json(await timeline(n, idOf(url.searchParams.get('before') ?? '')));
  if (a === 'people' && n && !post && b === 'mind') return json(await mind(n));
  if (a === 'people' && n && !post && b === 'suggest') return json(await suggest(n));
  if (a === 'people' && n && !post && b === 'prep') return json(await prep(n));
  if (a === 'estimates' && idOf(id) && AFTER.includes(b)) return json(await afterCall(n, b, post, body)); // After the call: the recap, the prompt for Claude and its answer (callflow.ts).
  if (a === 'estimates') { const r = await estimates(path.split('/').slice(1), post, body, url); return r instanceof Response ? r : json(r); } // The worksheet of a call (estimates.ts).
  if (a === 'as') { if (!idOf(id)) throw new Fail(404, 'Not found.'); return asClient(req, idOf(id), path.split('/').slice(2).join('/')); } // A client's portal, read only (portal.ts).
  const answer = await platform(req, path, url, body);
  if (answer) return answer;

  if (a === 'threads' && !id) {
    if (!ro) {
      await checkDeliveries().catch(() => {});
      await later(Promise.all([whatsapp.files(), instagram.catchUp()]));
      await sortOld().catch((e) => console.error('inbox sort:', e.message)); // Once after a deploy: what already waits is sorted too (sort.ts).
    }
    const folder = ['inbox', 'done', 'junk'].includes(url.searchParams.get('folder') ?? '') ? url.searchParams.get('folder') : 'inbox', find = str(url.searchParams.get('find'), 100), most = Math.min(10_000, Math.max(100, idOf(url.searchParams.get('most') ?? '')));
    // Where it came from (the dropdown above the list), and in Unrelated which kind. An old junk thread without a kind is spam.
    const from = ORIGINS.includes(url.searchParams.get('from') ?? '') ? url.searchParams.get('from') : '', kind = folder === 'junk' && !find && (KINDS as string[]).includes(url.searchParams.get('kind') ?? '') ? url.searchParams.get('kind') : '';
    // Unrelated holds what comes from services: sign-in codes, password resets, account notices. A read-only key must never be a way into those accounts, so it sees no Unrelated at all (agentkeys.ts).
    if (ro && folder === 'junk') throw new Fail(403, "An agent key can't open Unrelated.");
    if (folder === 'junk' && !find && (!kind || kind === 'spam') && !ro) await sawSpam(); // Alex looked at Spam: Today's line "The assistant moved N to Spam" starts again (sort.ts).
    const rows = await q(`SELECT t.id, t.subject, t.folder, t.kind, t.unread, t.channel, ${CHANNEL_OF('t')} AS origin, t.last_at, p.name, p.email, p.stage, p.visit_id, m.body AS last, m.direction, m.status, EXISTS (SELECT 1 FROM drafts d WHERE d.thread_id = t.id AND d.status = 'open') AS drafted FROM threads t JOIN people p ON p.id = t.person_id
      LEFT JOIN LATERAL (SELECT left(COALESCE(NULLIF(${UNREF('body')}, ''), headers->>'note', ''), 160) AS body, direction, status FROM messages WHERE thread_id = t.id AND NOT headers ? 'robot' ORDER BY created_at DESC LIMIT 1) m ON true
      WHERE ${ro ? `t.folder <> 'junk' AND ` : ''}${find ? `(p.name ILIKE $1 OR p.email ILIKE $1 OR array_to_string(p.old_emails, ' ') ILIKE $1 OR p.phone ILIKE $1 OR t.subject ILIKE $1 OR EXISTS (SELECT 1 FROM messages x WHERE x.thread_id = t.id AND x.body ILIKE $1))` : 't.folder = $1'}
        AND ($2::text = '' OR ${CHANNEL_OF('t')} = $2::text) AND ($3::text = '' OR COALESCE(NULLIF(t.kind, 'inbox'), 'spam') = $3::text) ORDER BY t.last_at DESC, t.id DESC LIMIT ${most + 1}`, [find ? `%${find.replace(/[%_\\]/g, '\\$&')}%` : folder, from, kind]);
    // Where each of them came from, as the page "Where clients come from" reads it. The visit's own number stays here.
    const shown = rows.slice(0, most), came = await cameFrom(shown.map((r) => r.visit_id));
    // The red numbers on the tabs: what is unread in each, in Unrelated from the last 7 days. `unread` (the Inbox's) is the admin's own number too, and `junk` the Unrelated one, as before.
    const n = (await one(`SELECT count(*) FILTER (WHERE folder = 'inbox')::int AS unread, count(*) FILTER (WHERE folder = 'done')::int AS done, count(*) FILTER (WHERE folder = 'junk' AND last_at > now() - interval '7 days')::int AS junk,
      ${KINDS.map((k) => `count(*) FILTER (WHERE folder = 'junk' AND last_at > now() - interval '7 days' AND COALESCE(NULLIF(kind, 'inbox'), 'spam') = '${k}')::int AS ${k}`).join(', ')} FROM threads WHERE unread`))!;
    return json({ threads: shown.map(({ visit_id, ...r }) => ({ ...r, came: came.get(visit_id) ?? null })), more: rows.length > most, unread: n.unread, junk: n.junk, counts: { inbox: n.unread, done: n.done, junk: n.junk, ...Object.fromEntries(KINDS.map((k) => [k, n[k]])) } });
  }
  if (a === 'threads' && n && !b) {
    if (post) {
      if (['inbox', 'done', 'junk'].includes(body.folder)) {
        if (body.kind !== undefined && !(body.folder === 'junk' && (KINDS as string[]).includes(body.kind))) throw new Fail(400, 'Choose Spam, Personal, Accounts & notices or Other.');
        await tx(async () => {
          // What came in since Alex last looked must not disappear together with what is done.
          if (body.folder === 'done' && Number.isInteger(body.seen) && (await newer(n, body.seen))) throw new Fail(409, 'They wrote again. Read that first.');
          // Out of Junk: Alex says that it is no newsletter, so it counts as written by a person from now on.
          if (body.folder === 'inbox') await q(`UPDATE messages SET headers = headers - 'bulk' || '{"auto": false}' WHERE thread_id = $1 AND headers ? 'bulk'`, [n]);
          // Into Unrelated with its kind (Spam when none is said); out of it into the inbox for good: nothing sorts it again. Done keeps what it was, and counts as looked at: when they write again it comes back to the inbox, and nothing sorts it away.
          // Moved by hand: the assistant never moves it again (sort.ts moveSpam).
          await q(`UPDATE threads SET folder = $2, kind = CASE $2 WHEN 'junk' THEN $3 WHEN 'inbox' THEN 'inbox' ELSE COALESCE(kind, 'inbox') END, moved_by = 'alex' WHERE id = $1`, [n, body.folder, body.kind ?? 'spam']);
        });
        // Junk is no idea, or every robot would make the ads look better than they are.
        await q(`UPDATE visits v SET lead = x.good, form_started = x.good FROM (SELECT h.visit_id, EXISTS (SELECT 1 FROM threads o WHERE o.person_id = h.id AND o.channel = 'site' AND o.folder <> 'junk') AS good FROM threads t JOIN people h ON h.id = t.person_id WHERE t.id = $1 AND t.channel = 'site') x WHERE v.id = x.visit_id`, [n]);
      }
      if (typeof body.unread === 'boolean') await q(`UPDATE threads SET unread = $2 WHERE id = $1`, [n, body.unread]);
      return json({ ok: true });
    }
    if (!ro) await checkDeliveries().catch(() => {});
    const t = await one(`SELECT t.*, row_to_json(p) AS person FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = $1`, [n]);
    if (!t) throw new Fail(404, 'That conversation is gone.');
    if (ro && t.folder === 'junk') throw new Fail(403, "An agent key can't open Unrelated."); // See the list above.
    const messages = await q(`SELECT m.id, m.direction, m.from_name, m.from_email, m.subject, m.body, m.html IS NOT NULL AS rich, CASE WHEN m.html IS NULL AND m.direction = 'in' AND btrim(replace(m.headers->>'text', E'\\r', ''), E' \\n') <> btrim(replace(m.body, E'\\r', ''), E' \\n') THEN m.headers->>'text' END AS whole, m.status, m.error, m.warning, m.headers ? 'robot' AS robot, m.headers ? 'ack' AS ack, NULLIF(concat_ws(' ', m.headers->>'note', CASE WHEN m.headers->>'light' = 'true' THEN $2 END), '') AS note, m.headers->>'reply' AS reply, m.headers->>'reaction' AS reaction, m.headers ? 'edited' AS edited, COALESCE(m.headers->>'portal' = $3 AND m.status <> 'failed', false) AS page, m.created_at, (SELECT s.id::int FROM samples s WHERE s.message_id = m.id) AS sample,
      (SELECT json_build_object('id', r.id, 'title', r.title) FROM requests r WHERE r.message_id = m.id) AS request FROM messages m WHERE m.thread_id = $1 ORDER BY m.created_at, m.id`, [n, LOST, t.folder === 'junk' ? '' : String(t.person_id)]);  // "Also on their page" only where they see it (shapes.ts ON_PAGE): not after a failed send, not from Unrelated.
    const files = (await q(`SELECT a.id, a.message_id, a.name, a.type, a.size, a.data IS NOT NULL AS saved, m.headers ? 'media' AS coming FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.thread_id = $1 AND a.cid IS NULL ORDER BY a.id`, [n])).map((f) => ({ ...f, sound: !!CHANNEL[t.channel] && SOUND.test(f.type) })); // From emails, sounds stay files: many come in kinds no browser plays, and from anybody.
    // For turning a message into a request. Pictures inside an email count too: many phones send them that way.
    const projects = await q(`SELECT id::int, name, phase FROM projects WHERE person_id = $1 ORDER BY (phase = 'ended'), id DESC`, [t.person_id]);
    const pictures = projects.length ? await q(`SELECT a.id::int, a.message_id, a.name, a.size, a.cid IS NOT NULL AS inside FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.thread_id = $1 AND m.direction = 'in' AND ${PICTURE} ORDER BY a.id`, [n]) : [];
    const visit = t.person.visit_id ? await one(`SELECT source, campaign, landing, device, country, seconds, projects, started_at FROM visits WHERE id = $1`, [t.person.visit_id]) : null;
    if (!ro) await q(`UPDATE threads SET unread = false WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'in' AND id > $2)`, [n, Math.max(0, ...messages.map((m) => Number(m.id)))]); // Only what is in this answer is read.
    // For an agent no chat window: Instagram's may ask Meta whose account it is and keep the answer.
    const by = CHANNEL[t.channel], chat = by ? { chat: ro ? null : await chatOf(by, n, t.person_id), same: await likely(t.person_id), loose: await loose(t.person_id) } : {};
    // "Use this as an example?" is asked no more (Alex, December 19, 2026): the assistant learns from how Alex changes its drafts (taught.ts).
    // The draft Alex works with: one Alex asked for comes before one written on arrival. A newer arrival draft beside it is `fresh`, offered and never put in its place.
    const opens = await q(`SELECT id, text, used FROM drafts WHERE thread_id = $1 AND status = 'open' ORDER BY id DESC LIMIT 6`, [n]), asked = opens.find((d) => !d.used?.auto), arrived = opens.find((d) => d.used?.auto);
    const draft = asked ?? arrived ?? null, fresh = asked && arrived && Number(arrived.id) > Number(asked.id) ? arrived : null;
    // After WhatsApp's or Instagram's 24 hours only the prepared message can go. The draft says so, also when it was written in time.
    if ('chat' in chat && chat.chat && (!chat.chat.until || +new Date(chat.chat.until) < Date.now())) for (const d of [draft, fresh]) if (d) d.used = { ...d.used, closed: true, ask: [`The 24 hours are over, so this can't go out as it is.${chat.chat.ask ? ' Send the prepared message first to ask them to write back, then send this.' : ' Wait until they write again.'}`, ...(d.used?.ask ?? [])] };
    const channels = await q(`SELECT ${CHANNEL_OF('t')} AS channel, t.id::int AS thread FROM threads t WHERE t.person_id = $1 AND t.folder <> 'junk' ORDER BY t.last_at DESC, t.id DESC`, [t.person_id]); // The person's other conversations, for the header.
    return json({ ...t, ...chat, messages, files, projects, pictures, visit, draft, fresh, channels, joined: (await joinedBy(n)) ?? null });
  }
  if (a === 'threads' && n && ['brief', 'draft'].includes(b) && post) return json(await assist(n, b, body));
  if (a === 'threads' && idOf(id) && b === 'aside') return json(await aside(idOf(id), path.split('/')[3] ?? '', post, body)); // The assistant under the reply box (aside.ts).
  if (a === 'threads' && b === 'send' && post) {
    const text = str(body.text, 20_000), by = CHANNEL[(await one(`SELECT channel FROM threads WHERE id = $1`, [n]))?.channel], photo = by ? photoOf(body.photo) : undefined, seen = idOf(String(body.seen ?? '')) || undefined;
    if (by && body.ask === true) { await sendChat(by, n, '', { ask: true, seen }); return json({ ok: true, learned: [] }); }
    if (!text && !photo) throw new Fail(400, 'Write something first.');
    await (by === instagram.IG ? instagram.send(n, text, { photo, seen }) : by ? sendChat(by, n, text, { photo, seen }) : sendReply(n, text, seen));
    if (!text) return json({ ok: true, learned: [] });
    // The email is out; a problem while learning must not look like a problem with sending. And nobody waits for it: the page asks for the lessons afterwards. One that was open before December 17, 2026 still gets them here.
    const from = await file(n, text).catch((e) => { console.error('learning failed:', e.message); return null; });
    await later(notice(n)); // What the conversation says about them, for their own assistant.
    return json(body.later === true ? { ok: true, learned: [], learn: from } : { ok: true, learned: from === null ? [] : await learn(n, text, from).catch((e) => { console.error('learning failed:', e.message); return []; }) });
  }
  if (a === 'threads' && n && b === 'learn' && post) return json({ learned: await learn(n, str(body.text, 20_000), idOf(String(body.draft ?? ''))) });
  if (a === 'messages' && b === 'view') {
    const m = await one(`SELECT m.id, m.html, (SELECT count(*) FROM messages o WHERE o.thread_id = m.thread_id AND o.direction = 'out' AND o.status <> 'failed' AND NOT o.headers ? 'robot')::int AS answered FROM messages m WHERE m.id = $1 AND m.html IS NOT NULL`, [n]);
    if (!m) throw new Fail(404, 'No such email.');
    return json(await view(m, url.searchParams.get('pictures') === '1' || m.answered > 0));
  }
  if (a === 'files' && n) {
    const f = await one(`SELECT name, type, encode(data, 'base64') AS b64 FROM attachments WHERE id = $1 AND data IS NOT NULL`, [n]);
    if (!f) throw new Fail(404, 'That file was too large to keep. If it came by email, it is still in your Gmail.');
    return sendFile(f, req.headers.get('range'));
  }
  if (a === 'knowledge') {
    if (!id && !post) {
      const s = (await one(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS sent, avg(kept) FILTER (WHERE status = 'sent')::real AS kept, (SELECT avg(kept) FROM (SELECT kept FROM drafts WHERE status = 'sent' ORDER BY id DESC LIMIT 10) x)::real AS lately FROM drafts`))!;
      return json({ samples: await allSamples(), taught: await allTaught(), site: siteFacts(),
        // What its own lessons from Alex's edits saved by themselves (agent.ts learn, since December 19, 2026): for everybody, or for one client.
        lessons: await q(`SELECT * FROM (SELECT 'k' || id AS key, id::int, text, NULL::int AS person, NULL AS name, created_at FROM knowledge WHERE learned AND status = 'active' UNION ALL SELECT 'm' || m.id, m.id::int, m.text, h.id::int, COALESCE(NULLIF(h.name, ''), h.email), m.created_at FROM client_memory m JOIN people h ON h.id = m.person_id WHERE m.source = 'edit' AND m.status = 'active') x ORDER BY created_at DESC LIMIT 40`), items: await q(`SELECT * FROM knowledge WHERE status <> 'off' ORDER BY status DESC, id DESC`), score: s,
        theirs: await q(`SELECT m.id::int, m.text, h.id::int AS person, COALESCE(NULLIF(h.name, ''), h.email) AS name FROM client_memory m JOIN people h ON h.id = m.person_id WHERE m.status = 'proposed' ORDER BY m.id DESC LIMIT 50`) });
    }
    if (!id && post) { const text = str(body.text, 500), kind = ['fact', 'rule', 'style'].includes(body.kind) ? body.kind : 'fact'; if (!text) throw new Fail(400, 'Write something first.'); return json(await one(`INSERT INTO knowledge (kind, text) VALUES ($1,$2) RETURNING *`, [kind, text])); }
    if (post) { if (['active', 'off'].includes(body.status)) await q(`UPDATE knowledge SET status = $2 WHERE id = $1`, [n, body.status]); if (str(body.text, 500)) await reword(n, null, str(body.text, 500), body.was); return json({ ok: true }); }
  }
  if (a === 'samples' && post) return json(await samples(id ?? '', b, body));
  if (a === 'taught' && post) return json(await taught(n, b)); // What it learned from Alex's changes: remove one (taught.ts).
  if (a === 'helper') return json(await helper(id ?? '', post, body, url));
  throw new Fail(404, 'Not found.');
}

export async function handle(req: Request): Promise<Response> {
  const r = await answer(req);
  // What may change money forgets the overview kept by ledger.ts: anything Alex saves in the admin, Stripe's messages and the payment pages, the ads scripts. Only after it was let in and done.
  if (req.method === 'POST' && r.status < 400 && /^\/?(api\/)?(admin\/|stripe$|pay\/|ads(\/bing)?$)/.test(new URL(req.url).searchParams.get('path') ?? new URL(req.url).pathname)) await later(forgetLedger());
  // Alex's devices hear what just came in (push.ts), only after a call that was let in. Nobody waits for it, and without its keys it does nothing.
  await later(pushAfter(req, r.status));
  // A client's devices hear what Alex just did for them (client-push.ts): the same keys, lists of their own.
  await later(clientPushAfter(req, r.status));
  return r;
}
async function answer(req: Request): Promise<Response> {
  const url = new URL(req.url), path = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g, '');
  if (wasDark()) await later(light());
  try {
    // An agent's key opens the admin and nothing else: never the portal, a client's payment page or anything public (agentkeys.ts).
    if (!path.startsWith('admin/') && agentShaped(req)) throw new Fail(403, 'An agent key only opens the admin.');
    const r = await open(req, path, url);
    if (r) return r;
    if (path === 'stripe' || path.startsWith('pay/')) return await openCards(req, path, url);
    if (path.startsWith('portal/')) return await portal(req, path.slice(7));
    if (!path.startsWith('admin/')) throw new Fail(404, 'Not found.');
    // A Bearer header is an agent's key, also beside Alex's cookie, which it never borrows: only GETs on the pages in READS, read only, with no cookie and no origin asked for (agentkeys.ts).
    if (bearer(req) !== null) { await letAgentIn(req, path.slice(6), url); return await inTurn(() => readOnly(() => admin(req, path.slice(6), url)), tooMany); }
    await requireOwner(req);
    // Sound, not JSON: read before admin() reads every POST as JSON (hear.ts).
    if (path === 'admin/hear') return await hear(req);
    return await admin(req, path.slice(6), url);
  } catch (e) {
    if (e instanceof Fail) return json({ ...e.more, error: e.message }, e.status);
    console.error(e);
    await later(noticed(e, path), 2000);
    return json({ error: 'Something went wrong on our side. Try again.' }, 500);
  }
}
