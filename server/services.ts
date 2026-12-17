/**
 * The services gerz.dev runs on: the one place to change when one comes or goes. The admin shows a tile for each that is in use (Integrations)
 * and what each costs, month by month (Costs). Nothing here is a secret: links are built from names, never from keys.
 *
 * - `shown`: which settings make it count as in use. Empty: always, because the site can't run without it.
 * - `watch`: keys of the daily check (watch-checks.ts) that are about this service. An open one says "Failing" or "Needs a look".
 * - `cost`: where its money comes from. 'plan' is the price Alex enters once on the Costs page (with the month it starts);
 *   'ads' comes from Google's script, 'ai' from what the assistant counted, 'fees' from the card payments the site knows.
 * - `also`: how lines on the Money page are called that belong to it, so a price written down there counts here too.
 */
export interface Service { key: string; name: string; does: string; link: () => string; button: string; shown: string[]; watch: string[]; cost: 'plan' | 'ads' | 'ai' | 'fees'; also?: string[]; per?: 'month' | 'year' }

/** Fill in to open the project itself instead of a page where Vercel asks which one: the part after vercel.com/ when you look at the project. */
const VERCEL_TEAM = '', VERCEL_PROJECT = 'alex-website', REPO = 'agerzon21/alex-website', DOMAIN = 'gerz.dev';
const env = (k: string) => process.env[k]?.trim() ?? '';
const vercel = (rest = '') => (VERCEL_TEAM ? `https://vercel.com/${VERCEL_TEAM}/${VERCEL_PROJECT}${rest}` : `https://vercel.com/d?to=${encodeURIComponent(`/[team]/[project]${rest}`)}`);
/** The repository Vercel builds from, as Vercel says it. Plain names only. */
const repo = () => { const o = env('VERCEL_GIT_REPO_OWNER'), s = env('VERCEL_GIT_REPO_SLUG'), w = env('WORKER_REPO'), ok = (x: string) => /^[\w.-]+\/[\w.-]+$/.test(x); return ok(`${o}/${s}`) ? `${o}/${s}` : ok(w) ? w : REPO; };

export const SERVICES: Service[] = [
  { key: 'vercel', name: 'Vercel', does: 'Puts the site and this admin on the internet', link: () => vercel(), button: 'Open the project', shown: [], watch: ['site', 'errors'], cost: 'plan', also: ['vercel'] },
  { key: 'neon', name: 'Neon', does: 'Keeps the database: clients, messages, payments', link: () => vercel('/stores'), button: 'Open it in Vercel, Storage', shown: [], watch: ['database'], cost: 'plan', also: ['neon'] },
  { key: 'resend', name: 'Resend', does: 'Sends every email from the site', link: () => 'https://resend.com/emails', button: 'Open the sent emails', shown: [], watch: ['email', 'notice', 'limit', 'lost'], cost: 'plan', also: ['resend'] },
  { key: 'improvmx', name: 'ImprovMX', does: `Brings emails to alex@${DOMAIN} here and to Gmail`, link: () => 'https://app.improvmx.com/', button: 'Open ImprovMX', shown: [], watch: ['incoming'], cost: 'plan', also: ['improvmx'] },
  { key: 'stripe', name: 'Stripe', does: 'Takes card payments from clients', link: () => 'https://dashboard.stripe.com/payments', button: 'Open the payments', shown: [], watch: ['payments'], cost: 'fees' },
  { key: 'ads', name: 'Google Ads', does: 'Shows the ads; its script sends what they cost', link: () => 'https://ads.google.com/aw/campaigns', button: 'Open the campaigns', shown: ['ADS_TOKEN'], watch: ['hourly'], cost: 'ads' },
  { key: 'openai', name: 'OpenAI', does: 'Runs the assistant that drafts replies', link: () => 'https://platform.openai.com/usage', button: 'Open the usage', shown: ['OPENAI_API_KEY'], watch: ['assistant', 'budget'], cost: 'ai' },
  { key: 'github', name: 'GitHub', does: 'Keeps the code, and makes small changes for clients', link: () => `https://github.com/${repo()}`, button: 'Open the code', shown: [], watch: ['requests'], cost: 'plan', also: ['github'] },
  { key: 'namecheap', name: 'Namecheap', does: `Holds the web address ${DOMAIN}`, link: () => 'https://ap.www.namecheap.com/domains/list/', button: 'Open the domains', shown: [], watch: [], cost: 'plan', also: ['namecheap', `${DOMAIN} address`], per: 'year' },
  { key: 'meta', name: 'Meta', does: 'Brings WhatsApp and Instagram messages into the inbox', link: () => 'https://business.facebook.com/', button: 'Open Meta Business', shown: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_APP_SECRET'], watch: ['instagram', 'whatsapp'], cost: 'plan', also: ['meta', 'whatsapp', 'instagram'] },
];
/** In use: always, or as soon as one of its settings is there. */
export const inUse = () => SERVICES.filter((s) => !s.shown.length || s.shown.some((k) => env(k)));
