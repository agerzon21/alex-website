import type { CardPricing, Later, Ways } from './pay.js';
import type { OfferTax, TaxSetting } from './tax.js';
import type { Due } from './deadlines.js';
import type { CareSize } from './carewords.js';
import type { CarePlan, CarePromo } from './careflow.js';
export type { CareSize } from './carewords.js';

/**
 * The contract between the server, Alex's admin (/admin) and the clients' portal (/portal, reached through /login).
 * Server, admin and portal all import these types. Change a shape here first, then everywhere.
 * Money is in whole dollars, and without sales tax. Only `tax` beside it can have cents (src/shared/tax.ts). Dates are 'YYYY-MM-DD', moments are ISO strings. IDs are numbers.
 */
export type Stage = 'new' | 'talking' | 'quoted' | 'won' | 'lost';
export type Phase = 'planning' | 'design' | 'building' | 'review' | 'live' | 'paused' | 'ended';
export const PHASES: { key: Phase; name: string; client: string }[] = [
  { key: 'planning', name: 'Planning', client: 'We agree on what it does.' }, { key: 'design', name: 'Design', client: 'You see how it will look.' }, { key: 'building', name: 'Building', client: 'It gets built and tested.' },
  { key: 'review', name: 'Your review', client: 'You try everything and tell me what to change.' }, { key: 'live', name: 'Live', client: 'It is out in the world.' },
];
export type Kind = 'website' | 'business' | 'app' | 'other';

export interface Person { id: number; /** None for somebody who only wrote on WhatsApp or Instagram. Then there is always a name. */ email: string | null; name: string | null; phone: string | null; company: string | null; stage: Stage; note: string; created_at: string; last_at: string | null; source: string | null; campaign: string | null; thread: number | null; unread: number; projects: number; open_requests: number; /** No to the latest proposal. */ said_no?: boolean; one_time: number; monthly: number; /** Their sales tax in percent, where it isn't the usual one. 0: they pay none, and `tax_why` says why. */ tax_rate: number | null; tax_why: string; /** Their payments open soon: no card payment until Alex opens them. An older server sends nothing. */ pay_soon?: boolean; /** A test client Alex made to walk the client side. Left out of Money, the Clients counts, reports and conversion uploads; everything else works as for anybody. An older server sends nothing. */ is_test?: boolean; /** When they got the one email that says payment is open. */ pay_open_told_at?: string | null; /** Why no more emails go to their address: it came back, or they marked one as spam (server/reach.ts). */ mail_bad: 'bounced' | 'complained' | null; mail_bad_at: string | null; next: Next | null ; /** Every channel they wrote on, newest first, and how many others could be the same person (server/same.ts). An older server sends neither. */ channels?: string[]; same?: number; /** Every one of those is only a weak match (a name, a number typed into a form): shown as "maybe". */ same_maybe?: boolean; /** What they owe now, as their Payments page says it (server/owed.ts). An older server sends nothing. */ owes?: { sum: number; keep: number; late: number } | null }
/** The one thing to do next for somebody, worked out by the server. `urgent` means it is late or a client is waiting. */
export interface Next { what: string; where: 'thread' | 'person' | 'project' | 'proposal' | 'request' | 'event'; id: number; due: string | null; urgent: boolean; /** For emails: the moment the promised 24 hours are over. */ by?: string; /** A text that can wait in the reply. Only Alex sends it. */ draft?: string; /** A button of its own, such as the sheet for a call. */ go?: { text: string; to: string }; /** A declined card. On Today it has a line of its own, whatever else waits for this person. */ card?: true; /** They wait for an answer, but emails to them come back. */ back?: true; /** A client on care whose 24 hours are over (server/clocks.ts). */ late?: true }
export interface Project { id: number; person_id: number; name: string; /** The app's own name in the stores. Empty: `appName` in access.ts makes one from `name`. */ app_name?: string; kind: Kind; phase: Phase; summary: string; url: string | null; admin_url: string | null; preview_url: string | null; repo: string | null; start_on: string | null; due_on: string | null; live_on: string | null; one_time: number; monthly: number; care: boolean; private_note: string; created_at: string; /** Made by a proposal for more than one project, and not the first of them: that proposal, whose payments are on the first project. */ paid_with?: number | null; /** The group of that proposal this project was made from (src/shared/groups.ts). */ offer_group?: string | null; /** Its care size (src/shared/careplan.ts). `monthly` is their own price. Null: none chosen yet. An older server sends nothing. */ care_size?: CareSize | null; /** The care agreed with the proposal (src/shared/careflow.ts), and the day it was accepted, the first of the 30 included days. */ care_plan?: CarePlan | null; care_since?: string | null; /** The promotion signed with it (src/shared/careflow.ts). */ care_promo?: CarePromo | null }
/** A service the site runs on, which the client pays directly at the vendor's price (plan_items, paid_to 'them'). Shown on their page like a line of an insurance policy. `price` in dollars, with cents. `about`: an estimate, billed by use. */
export interface CareItem { id: number; project_id: number; name: string; vendor: string; price: number; every: 'month' | 'year' | 'once'; needed: boolean; about: boolean; note: string; sort: number }
/** Something that has to happen. `who` says whose turn it is; only `visible` ones show in the portal. */
export interface Step { id: number; project_id: number; title: string; detail: string; who: 'me' | 'client'; due_on: string | null; done_at: string | null; sort: number; visible: boolean }
/** What a client receives: a link, a file or written instructions. They accept it or ask for changes. */
export interface Deliverable { id: number; project_id: number; title: string; note: string; kind: 'link' | 'file' | 'guide'; url: string | null; file_id: number | null; status: 'draft' | 'ready' | 'accepted' | 'changes'; answer: string | null; answered_at: string | null; created_at: string }
export interface FileInfo { id: number; project_id: number; name: string; type: string; size: number; by: 'me' | 'client'; created_at: string }
/**
 * An offer with one fixed price. Accepting it agrees to `one_time` and nothing else: `monthly` is only what care would cost, and the client chooses after launch, on their page.
 * With `credit_line` off, the client asked to leave out the gerz.dev line. With care, `monthly` then includes the $10 that costs; without care it costs nothing (parts.ts, `monthly`). With `line_free` it costs nothing either way.
 * `needs`, `steps` and `without` are points, one sentence each. Read them through `letterOf` in parts.ts: the oldest proposals have them inside `intro`.
 */
export interface Proposal { id: number; person_id: number; project_id: number | null; number: string; title: string; /** The opening. */ intro: string; items: { text: string; detail: string; price: number; /** The project this part belongs to (src/shared/groups.ts). Left out: the proposal's own. */ group?: string; /** A discount on the whole proposal, its price below zero: 0 in dollars, above 0 in hundredths of a percent (src/shared/discount.ts). */ off?: number }[]; /** What I need from you. */ needs: string[]; /** How it goes. */ steps: string[]; /** Not included. */ without: string[]; /** Anything else about the time after launch. */ after: string; one_time: number; monthly: number; deposit: number; /** Sales tax on top, fixed when it was sent. Null: none. */ tax?: OfferTax | null; /** 'dual': the prices are what we keep, and a card costs more (src/shared/pay.ts). Older proposals have one price. */ card_pricing?: CardPricing; credit_line: boolean; /** With `credit_line` off: Alex lets them leave the line out at no charge, so all of `monthly` is care. Older servers leave it out. */ line_free?: boolean; weeks: number | null; valid_until: string | null; status: 'draft' | 'sent' | 'accepted' | 'declined'; sent_at: string | null; seen_at: string | null; answered_at: string | null; accepted_name: string | null; /** The version of the agreement that was accepted with it. */ agreement?: number | null; /** The care size, which writes the care words (src/shared/careplan.ts). `care_words`: Alex's own words in their place. An older server sends neither. */ care_size?: CareSize | null; care_words?: string; /** Agreed on the call (src/shared/careflow.ts): Monthly, Yearly or No care. Null: sent before December 19, 2026, when the client chose after launch. */ care_plan?: CarePlan | null; /** The guide price a month it was sent with, care alone: a discount shows it to the client. */ care_normal?: number | null; /** Why care is above the guide price, in the proposal. */ care_why?: string; /** A promotion on Monthly (src/shared/careflow.ts): half price for some months, or months prepaid. Null: none. */ care_promo?: CarePromo | null }
/**
 * A change a client asks for. new -> working -> ready (a preview waits for Alex) -> live (approved and published) | answered | declined.
 * `level` is the assistant's judgment: simple, needs Alex, or flagged as risky or suspicious. Nothing reaches a client's site without Alex's approval.
 */
export interface Request { id: number; project_id: number; project: string; person: string; title: string; body: string; by: 'me' | 'client'; status: 'new' | 'working' | 'ready' | 'live' | 'answered' | 'declined'; level: 'simple' | 'alex' | 'flagged' | null; reason: string | null; plan: string | null; changes: string | null; preview_url: string | null; /** The exact version behind the preview. Approving names it, so nothing else can be published. */ commit: string | null; /** Set when Alex approves the preview. The status stays 'ready' until it is published. */ approved_at: string | null; created_at: string; updated_at: string; done_at: string | null; /** The conversation with the message it was made from. */ thread: number | null; /** The request this one asks to change, from "I'd like a change" on an update. An older server sends none. */ follows?: number | null }
/** An update is a note made from Claude Code's handoff (server/loop.ts). As a draft only Alex sees it; once shown it has their answer, and with a change the request that came of it. */
export interface UpdateParts { update?: boolean; url?: string | null; answer?: 'good' | 'change' | null; answer_request?: number | null }
export interface RequestNote extends UpdateParts { id: number; who: 'client' | 'me' | 'agent' | 'system'; text: string; visible: boolean; draft?: boolean; answered_at?: string | null; created_at: string }
export interface CalEvent { id: number; person_id: number | null; project_id: number | null; person: string | null; kind: 'call' | 'due' | 'launch' | 'other'; title: string; starts_at: string; ends_at: string | null; all_day: boolean; link: string | null; note: string; visible: boolean; /** What came of a call. 'write': an email about it is still to be sent. */ outcome?: 'write' | 'proposal' | 'again' | 'no' | 'done' | null; /** Read from a project, step, proposal or payment, so it is changed there. */ from?: 'project' | 'step' | 'proposal' | 'payment' | 'busy' }
/** How it was paid, inside a sentence. Zelle, Venmo, Cash App, Affirm and Klarna are names. */
export const how = (method: string) => (['Zelle', 'Venmo', 'Cash App', 'Affirm', 'Klarna'].includes(method) ? method : method.toLowerCase());
export interface Payment { id: number; project_id: number; label: string; amount: number; /** Sales tax on top of `amount`. They pay both (`whole` in tax.ts). */ tax: number; tax_rate: number; due_on: string | null; /** Due this many days after payments open; it gets its date then. */ open_days?: number | null; paid_on: string | null; method: string | null; monthly: boolean; /** Whether something went wrong. 'part' and 'refunded': money went back. 'disputed': their bank is asking, 'lost': it took the money back. */ state: 'open' | 'failed' | 'paid' | 'part' | 'refunded' | 'disputed' | 'lost'; /** Dollars that went back. */ refunded: number; failed_on: string | null; /** Paid by card, so there is a receipt, and only Stripe can change it. */ card: boolean; /** Whoever has this can pay it without signing in: /api/pay/<link>. */ link: string; /** Two prices: `amount` and `tax` are what we keep, and a card pays more (`byCard` in pay.ts). */ dual?: boolean; /** Dollars a card really paid, once it did. */ charged?: number | null; /** Their card payment went through at Stripe, and its confirmation hasn't arrived yet: nothing to pay, and no Pay button (server/stripe.ts `confirming`). */ confirming?: boolean; /** With `confirming`: what arrived didn't match it, and Alex looks at it. Still no Pay button. */ check?: boolean }
/** The monthly plan of a live project. 'offer': not chosen yet. 'self': they run it themselves. 'hand': chosen or paid without Stripe. The others follow the subscription in Stripe. `line` is what leaving out the gerz.dev line adds to care, for those who asked for that. 'line' plans (the line alone, without care) are from before December 18, 2026: none are started any more. */
export interface Plan { state: 'offer' | 'self' | 'hand' | 'active' | 'late' | 'ending' | 'ended'; what: 'care' | 'line'; amount: number; line: number | null; /** The gerz.dev line is left out at no charge (proposals.line_free): `amount` is all care. */ free_line?: boolean; renews_on: string | null; ends_on: string | null; failed_on: string | null; /** The day of the first charge by card, because the time before is paid another way. Null: the day they start. Left out when care can't be started by card, and once it was charged. */ first_on?: string | null; /** Sales tax a month, on top of `amount` and of `line`. Left out when there is none. */ tax?: number; line_tax?: number; by?: { rate: number; hosting: number }; /** Charged every year: `amount` and `tax` are then a year's. Left out: every month. */ every?: 'year';
  /**
   * Care agreed with the proposal (src/shared/careflow.ts), until a card plan runs: `plan` how it is paid, `since` the day of the yes, `starts` the day care begins (the later of 30 days or launch; null before launch),
   * and `first_on` the first charge. With `plan` 'none' nothing is charged and `starts` is the day of the handover. `amount` stays a month's care.
   */
  agreed?: { plan: CarePlan; since: string; starts: string | null; consent: boolean };
  /**
   * A promotion signed with the proposal (src/shared/careflow.ts), while it lasts: `ends` is the first charge at the plan's price again (null while that day isn't known: before launch),
   * `left` how many of its months are still to come. Prepaid: `due` the one payment's day, `paid` whether it is in, and the card plan's first charge is `ends`.
   */
  promo?: CarePromo & { ends: string | null; left: number; due?: string | null; paid?: boolean } }
/** One published version of the agreement. It never changes; a new text is a new version. */
export interface Agreement { id: number; text: string; created_at: string }
/** The Care terms a client reads before ticking their box (server/careterms.ts): one published version, filled in with their price. `key` names exactly these words and the box, and agreeing sends it back. */
export interface CareShown { id: number; created_at: string; text: string; box: string; key: string; /** Their newest yes to the Care terms for this project. */ agreed?: { at: string; terms: number } | null }
/** One yes to the Care terms, as it was kept (care_consents). It never changes. `name`: the typed name, only for yearly, which isn't sold yet. */
export interface CareConsent { id: number; project_id: number; project: string | null; terms_id: number; via: 'portal' | 'proposal'; email: string; name: string | null; at: string; box: string; text: string; plan: { monthly: number; tax: number; interval: 'month' | 'year'; size: string | null; first_on: string | null; from: string } }

/**
 * What Alex needs to know before naming a price. The assistant fills in what the conversation already says, and the page shows what is still missing.
 * `for`: which kinds of project the question matters for. `why` is for Alex, `ask` is ready to send to a client.
 */
/** One payment that is owed now (server/owed.ts). Dollars with cents. `sum` is what the client's page asks for, `keep` the lower price paid another way. `late`: whole days since its day, 0 on the day itself. */
export interface OwedPayment { id: number; project_id: number; project: string; label: string; due_on: string; late: number; sum: number; keep: number; monthly: boolean; failed: boolean }
export interface OwedPerson { id: number; name: string; sum: number; keep: number; late: number; payments: OwedPayment[] }
/** Money owed now: halves of a proposal and months of a plan whose day has come, not paid. `others`: the other ways to pay by name, such as "Zelle"; with none, a client only sees the card price. */
export interface Owed { sum: number; keep: number; others: string; people: OwedPerson[] }
/** What a button says in the admin's look at a client's portal (server/portal.ts `asClient`, src/admin/AsClient.tsx). The server refuses with it too. */
export const READ_ONLY = "This is how the client sees it, read only. Nothing was sent or changed.";
export const QUOTE: { key: string; name: string; ask: string; why: string; for: Kind[]; must: boolean }[] = [
  { key: 'goal', name: 'Goal', ask: 'What should it change for you or your customers?', why: 'Everything else follows from this.', for: ['website', 'business', 'app', 'other'], must: true },
  { key: 'audience', name: 'Who it is for', ask: 'Who will use it, and roughly how many people?', why: 'Decides phone or computer first, and the size of the system.', for: ['website', 'business', 'app', 'other'], must: true },
  { key: 'now', name: 'What they use today', ask: 'What do you use for this today, and what bothers you about it?', why: 'Shows what must not get lost, and what has to be moved over.', for: ['website', 'business', 'app', 'other'], must: false },
  { key: 'pages', name: 'Pages', ask: 'Which pages do you need? For example home, services, prices, about, contact.', why: 'The main cost of a simple site.', for: ['website', 'business'], must: true },
  { key: 'content', name: 'Texts and pictures', ask: 'Do you already have texts, photos and a logo, or do you need help with those?', why: 'Missing content is the most common delay.', for: ['website', 'business', 'app'], must: true },
  { key: 'booking', name: 'Booking', ask: 'What do people book, with whom, and what happens when they cancel?', why: 'Rules around booking cost more than the calendar itself.', for: ['business', 'app'], must: false },
  { key: 'payments', name: 'Payments', ask: 'Should people pay online? Once, in advance, or every month?', why: 'Card payments add setup, testing and refunds.', for: ['business', 'app'], must: true },
  { key: 'accounts', name: 'Accounts', ask: 'Do people need to sign in? What do they see there?', why: 'Sign-in means security, emails and support.', for: ['business', 'app'], must: true },
  { key: 'admin', name: 'Who runs it', ask: 'Who changes things later, and what do they need to change themselves?', why: 'Decides whether the site needs its own admin.', for: ['website', 'business', 'app'], must: true },
  { key: 'tools', name: 'Other tools', ask: 'Does it have to work with anything else, such as a calendar, a mailing list or a till?', why: 'Each connection is extra work and can break on its own.', for: ['business', 'app'], must: false },
  { key: 'platforms', name: 'Phones', ask: 'iPhone, Android, or both? Is a website enough to start?', why: 'A website first is often cheaper and quicker.', for: ['app'], must: true },
  { key: 'domain', name: 'Address', ask: 'Do you own a web address already? Where is it registered?', why: 'Needed for launch and for email.', for: ['website', 'business', 'app'], must: false },
  { key: 'deadline', name: 'Date', ask: 'Is there a date it has to be ready for, and why that date?', why: 'A real deadline changes the plan; a wish does not.', for: ['website', 'business', 'app', 'other'], must: true },
  { key: 'budget', name: 'Budget', ask: 'What budget do you have in mind, once and per month?', why: 'Saves both sides a proposal that cannot work.', for: ['website', 'business', 'app', 'other'], must: true },
  { key: 'examples', name: 'Examples', ask: 'Which two or three sites or apps do you like, and what do you like about them?', why: 'The quickest way to agree on a look.', for: ['website', 'business', 'app'], must: false },
  { key: 'decides', name: 'Who decides', ask: 'Who else has a say before you can start?', why: 'Avoids a second round with somebody new.', for: ['website', 'business', 'app', 'other'], must: false },
];
export interface Fact { key: string; value: string; by: 'client' | 'me' | 'assistant'; updated_at: string }

/** GET /api/admin/people/:id */
export interface PersonPage { person: Person; /** For somebody without an email who wrote in a chat: who it could be (server/same.ts). */ same?: { id: number; name: string | null; email: string | null; company: string | null; why: string }[]; /** Whether they can still become a part of somebody else. */ loose?: boolean; /** Emails outside of conversations that didn't arrive and weren't sent again. */ lost: { what: string; state: 'late' | 'failed' | 'bounced'; email: string; created_at: string }[]; facts: Fact[]; projects: Project[]; proposals: Proposal[]; requests: Request[]; events: CalEvent[]; payments: Payment[]; threads: { id: number; subject: string; last_at: string; unread: boolean; channel: string; last: string; /** The last word was Alex's. */ mine?: boolean; /** Everything the client wrote there, up to a limit. */ said?: string }[]; visit: { source: string; campaign: string | null; landing: string; device: string | null; country: string | null; seconds: number; projects: string[]; started_at: string } | null; portal: { invited_at: string | null; last_seen: string | null; /** Set while Alex has ended their access. */ ended_at: string | null; /** Whether they can sign in. */ open: boolean }; cards: boolean; tax: TaxSetting | null; /** Moments Alex could call them, for "Suggest a call" (server/talk.ts). */ times?: string[]; /** Alex's other ways to pay (Money, Other ways to pay). */ ways?: Ways; /** Every yes to the Care terms, newest first (server/careterms.ts). An older server sends none. */ care_consents?: CareConsent[]; /** Their projects that have a review (server/reviews.ts). */ reviewed?: number[]; /** Google's address for writing a review, when it is set. */ google_review?: string | null }
/** GET /api/admin/projects/:id */
export interface ProjectPage { project: Project; person: Person; steps: Step[]; deliverables: Deliverable[]; files: FileInfo[]; requests: Request[]; payments: Payment[]; proposals: Proposal[]; events: CalEvent[]; cards: boolean; /** Null while sales tax is off. */ tax: TaxSetting | null; plan: Plan | null; /** The other projects made by the same yes, when one proposal made several. */ siblings?: Project[]; /** The services the client pays directly. An older server sends nothing. */ care_items?: CareItem[] }
/** GET /api/admin/projects/:id/brief: everything known about a project, as Markdown for Claude Code. `held`: what a client wrote that reads like instructions for software; it isn't in the text. `open`: what has to be known before building. `read`: whether they wrote anything. `app`: the folder is made from the starter kit for apps, not from the one for websites. */
export interface BuildBrief { text: string; name: string; app: boolean; held: { where: string; text: string }[]; open: string[]; files: number; read: boolean }
/** The brief under a name of its own, so an older download can't be mistaken for it, and the command that makes the project's folder from it (scripts/start.sh). Only small letters, numbers and - get into it. */
export const startWith = (name: string, now = Date.now()) => { const file = `${name.replace(/(-brief)?\.md$/, '').replace(/[^a-z0-9-]/g, '')}-brief-${now.toString(36)}.md`; return { file, files: file.replace(/\.md$/, '-files.zip'), command: `bash ~/Documents/Projects/AlexWebsite/scripts/start.sh ${file}` }; };
/** GET /api/admin/today. `waiting`: everything a client is waiting for, with their name in `what`. `next`: the one next thing per person, and a line of its own for every declined card, most urgent first. `events`: today and the next seven days. */
export interface Today { waiting: Next[]; next: (Next & { person: string | null })[]; events: CalEvent[]; counts: { leads: number; clients: number; building: number; requests: number; monthly: number; /** What the assistant would like to remember and waits for a yes. */ lessons?: number; /** How many conversations the assistant moved to Spam since Alex last looked there (server/sort.ts MOVED_TO_SPAM). */ spam?: number }; news: { when: string; text: string; where: Next['where']; id: number }[]; /** An older server sends nothing. */ owed?: Owed; /** The business's own tax and filing dates within 14 days, or late (src/shared/deadlines.ts). */ deadlines?: Due[]; /** The 24-hour clocks of clients on care that run now (server/clocks.ts). An older server sends nothing. */ clocks?: ReplyClock[]; /** Alex's days off, now or within a week. */ away?: AwaySoon }
/** One client on care who waits for an answer. `where` and `id` lead there; `note`: their note on a request. */
export interface ReplyClock { where: 'thread' | 'request'; id: number; person: string; words: string; note: boolean; arrived: string; by: string; late: boolean; soon: boolean }
/** Days off: the first and the last, and the day answers come again. */
export interface AwaySoon { from: string; to: string; back: string }

/** GET /api/admin/care/:project. How the site of a client with care does (server/care.ts). `site` is null until the first daily check. `notes` are quiet remarks. `note`: the month whose note waits to be read and sent. */
export interface CareInfo { url: boolean; site: { state: 'ok' | 'bad' | 'unsure'; at: string; since: string; wrong: string; todo: string; notes: string[]; ms: number | null; cert_until: string | null; domain_until: string | null } | null; /** Set by hand, after a backup was really made. */ backup_on: string | null; backup_late: boolean; note: string | null }

/** GET /api/portal/home: everything a signed-in client may see, and nothing else. No private notes, no repo, no assistant remarks. */
export interface PortalHome { me: { name: string | null; email: string; company: string | null }; projects: (Pick<Project, 'id' | 'name' | 'kind' | 'phase' | 'summary' | 'url' | 'admin_url' | 'preview_url' | 'due_on' | 'live_on' | 'monthly' | 'care' | 'paid_with' | 'offer_group' | 'care_size'> & { /** The services they pay directly, for "Your care plan". */ care_items?: CareItem[]; steps: Pick<Step, 'id' | 'title' | 'detail' | 'who' | 'due_on' | 'done_at'>[]; deliverables: Omit<Deliverable, 'project_id'>[]; files: FileInfo[]; requests: PortalRequest[]; payments: Payment[]; events: Pick<CalEvent, 'id' | 'kind' | 'title' | 'starts_at' | 'ends_at' | 'all_day' | 'link'>[]; /** After launch: what they choose or have chosen. */ plan?: Plan | null; /** What it costs after launch, beside the first payment, when no proposal has said it. */ costs?: string; /** Once it is live: their review, or null while they can still write one. */ review?: PortalReview | null })[]; proposals: Proposal[]; messages: PortalMessage[]; /** The last message they have read, on any device. */ read?: number; /** The day Alex is back, while the calendar says they are away. */ back?: string; /** Alex's days off, now or within a week (server/clocks.ts). */ away?: AwaySoon; /** Whether they can pay by card here. */ cards?: boolean; /** Their payments open soon: nothing can be paid yet. */ soon?: boolean; /** When Alex opened their payments, in the last two weeks: their page says so, as the email did. */ opened?: string; /** Where else they can send money, once they have a project. */ ways?: Ways; /** The other ways to pay that are set up, by name, such as "Zelle or Venmo". Missing: only the card price shows. */ others?: string; /** Pay over time on Stripe's page, only the lenders Alex switched on, and only while cards work (src/shared/pay.ts `laterFor`). */ later?: Partial<Later>; /** The version that is accepted together with a proposal, once Alex has published one. */ agreement?: { id: number; created_at: string }; /** The newest Care terms, once Alex has published them: starting care then needs a tick under them. Accepting a proposal never does. */ care_terms?: { id: number; created_at: string }; /** Google's address for writing a review, once a project is live and it is set. */ google_review?: string }
export interface PortalRequest { id: number; title: string; body: string; status: Request['status']; created_at: string; done_at: string | null; /** The last note they have read. */ read?: number; notes: ({ id: number; who: 'client' | 'me' | 'agent' | 'system'; text: string; created_at: string } & UpdateParts)[]; follows?: number | null }
/** A client's own review of a project (server/reviews.ts). Its words can never change. */
export interface PortalReview { stars: number; text: string; may_show: boolean; created_at: string }
/** One review on the admin's Reviews page. */
export interface Review { id: number; project_id: number; project: string; person: number; client: string; company: string | null; stars: number; text: string; may_show: boolean; shown_name: string; status: 'pending' | 'approved' | 'hidden'; created_at: string; decided_at: string | null }
export interface PortalMessage { id: number; from: 'me' | 'alex'; text: string; created_at: string; /** What the device called it when it was sent. */ key?: string | null }

/*
 * Routes. POST bodies are JSON; a POST to a collection creates, a POST to an item changes only the fields it names. Errors are {error: 'A plain sentence.'}.
 * Both answer with the saved item, unless noted. Where a client is told by email, the answer also has `emailed`; false means it is saved, but the email didn't go out.
 *
 * Admin, all behind the owner's sign-in:
 *   GET  admin/today                      Today
 *   GET  admin/people                     {people: Person[]}          ?stage= ?find=
 *   POST admin/people                     {name, email, phone?, company?, note?} -> {id}
 *   GET  admin/people/:id                 PersonPage
 *   POST admin/people/:id                 Person fields
 *   POST admin/people/:id/facts           {key, value}                an empty value removes it
 *   POST admin/people/:id/read            -> {facts: Fact[]}          the assistant reads the conversations and fills in facts
 *   POST admin/people/:id/questions       -> {text}                   a short email draft asking for what is still missing
 *   POST admin/people/:id/invite          -> {ok}                     emails the client their way into the portal
 *   POST admin/people/:id/mail-again {by_hand?} -> {ok, refused?}       their address is right after all: emails may go there again. `refused`: what Resend said, then it stays closed
 *   POST admin/people/:id/end-access      -> {ok}                     signs the client out everywhere; no codes until the next invitation
 *   POST admin/people/:id/thread          -> {id}                     their newest conversation, or an empty one to write the first email in. {email: true}: never a chat
 *   POST admin/people/:id/merge           {into} -> {id}              somebody who only wrote in a chat becomes a part of somebody else
 *   POST admin/people/:id/apart           {person, no?: false}        says that these two are not the same, or takes it back
 *   GET|POST admin/projects, admin/projects/:id                       the list is {projects: (Project & {person: string})[]}. Going live finishes that step and dates the second payment; {tell: true} also emails the client
 *   GET  admin/projects/:id/brief         BuildBrief                  server/build.ts. Made from what is stored, without the assistant
 *   POST admin/projects/:id/news          {text} -> {person, line: Line}   a result from Claude Code becomes suggestions in the client's conversation with the assistant (helper.ts)
 *   POST admin/steps, admin/steps/:id, admin/steps/:id/remove         the same for deliverables, payments, events
 *   GET  admin/projects/:id/files         a zip of everything that came for it: uploads, and what the client sent with emails and chats
 *   POST admin/projects/:id/files         {name, type, data: base64}  up to 3 MB; GET admin/project-files/:id downloads. Clients see Alex's files only through a deliverable that isn't a draft
 *   POST admin/proposals, admin/proposals/:id ; admin/proposals/:id/send      changing one that was sent makes it a draft again, until it is sent again
 *   POST admin/people/:id/proposal        -> Proposal & {unsure: string[]}   the assistant writes a first draft from the facts; prices only from src/site/pricing.ts
 *   GET|POST admin/estimates, admin/estimates/:id/send|pdf|proposal   estimates from the worksheet of a call, in cents and with versions (server/estimates.ts, src/shared/estimate.ts)
 *   GET  admin/requests                   {requests: Request[]}       ?status=
 *   POST admin/requests                   {project_id, body, title?, message_id?, pictures?: ids} -> Request   a change that came by email or by phone. Nobody gets an email; from here on it is like one from the portal
 *   GET  admin/requests/:id               {request: Request, notes: RequestNote[]}
 *   POST admin/requests/:id               {status?, level?, title?}
 *   POST admin/requests/:id/note          {text, visible}             a visible note is emailed to the client
 *   POST admin/requests/:id/approve       {commit} must equal the request's current commit, otherwise 409 'This changed since you looked at it.'; publishing is done by the worker, then the client is told
 *   GET  admin/requests/:id/prompt        {text, name, held}           the request as a prompt for Claude Code, made anew each time (server/loop.ts)
 *   POST admin/requests/:id/handoff       {text} -> {what, draft: RequestNote | null}   OpenAI turns the agent's handoff into an update, which waits as a draft
 *   POST admin/requests/:id/update        {note, text?, url?, show?: true, drop?: true}  changes, throws away or shows the draft; shown, the client gets an email
 *   GET|POST admin/talk {days?, week?, weekend?} -> Talk             when Alex can talk (src/shared/talk.ts)
 *   GET|POST admin/care/:project {backup_on} -> CareInfo   ; .../note -> {thread, text, fresh} puts the monthly note into a reply box ; .../skip
 *   GET  admin/events                     {events: CalEvent[]}        ?from= ?to=   includes dates of projects, steps, proposals and payments
 *
 * Portal:
 *   POST portal/code {email}, portal/sign-in {email, code}, portal/sign-out   the answer is the same for unknown addresses
 *   GET  portal/home                      PortalHome
 *   POST portal/messages {text, step?} ; portal/requests {project_id, title, body} ; portal/requests/:id/note {text}
 *   POST portal/messages/read {id} ; portal/requests/:id/read {id}   the newest message or note they have seen, for their other devices
 *   POST portal/requests/:id/answer {update, answer: 'good'|'change', note?} -> {answer, request}   their answer to an update; a change is a new request that follows this one
 *   POST portal/steps/:id/done ; portal/deliverables/:id {answer: 'accepted' | 'changes', note}
 *   POST portal/proposals/:id {answer: 'accepted' | 'declined', name, sent_at}   sent_at exactly as it was shown, so nobody accepts a version they haven't seen
 *   POST portal/projects/:id/files {name, type, data, with?: 'request', step?, key?, n?, of?} ; GET portal/files/:id   over 3 MB in `of` pieces, one after the other, under the same `key`; before the last one the answer is {next}
 *   GET  portal/agreement/:id             Agreement                   with one published, accepting a proposal also needs {agreement: its id}
 *   GET  portal/care-terms/project/:id    CareShown                   the Care terms filled in for them. With any published, starting care also needs {care_terms: id, care_key: key, care_ok: true}; accepting a proposal never does
 *
 * Cards (server/stripe.ts), only while they are on:
 *   POST portal/pay/:payment              -> {url}                    Stripe's page. Only Stripe's signed message marks it as paid
 *   GET  portal/pay/:payment, portal/plan/:project   -> {state: 'paid' | 'waiting' | 'check' | 'open'}   after coming back
 *   POST portal/plan/:project {choice: 'care' | 'line' | 'self'}   -> {url} or {ok}. Also without cards: then the choice is saved and Alex is told
 *   POST portal/card/:project             -> {url}                    Stripe's page to change the card or stop the plan
 *   POST portal/plan/:project {choice: 'cancel' | 'keep'}   -> {ok}   Cancel care: it runs to the end of the paid month, then the handover; Keep care takes that back
 *   GET  portal/receipt/:payment          leads to the receipt
 *   GET|POST pay/:link                    a page to pay one payment without signing in ; POST stripe   Stripe's messages
 *   GET|POST admin/tax {on?, rate?, sites?, apps?, care?} -> {tax: TaxSetting, quarters: {from, until, cents}[]}   sales tax (server/tax.ts). A payment takes {taxed: false} to leave it out
 *   GET|POST admin/agreement {text}       -> {agreement: Agreement | null, cards: string}   a POST publishes a new version
 *   GET|POST admin/care-terms {text, from} -> {terms: Agreement | null}   the Care terms, published and kept like the agreement
 */
