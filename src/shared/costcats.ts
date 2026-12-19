/**
 * The groups of "Spend vs make" on Money (server/ledger.ts, src/admin/SpendMake.tsx), in the order they show. The same eight groups as Vero Photography's admin,
 * so both read alike. Admin only: nothing here is a price, and the public site never loads it.
 */
export const CATS = [['ads', 'Ads'], ['hosting', 'Hosting & data'], ['email', 'Email'], ['domains', 'Domains'], ['ai', 'AI tools'], ['software', 'Software & subscriptions'], ['fees', 'Fees'], ['other', 'Other']] as const;
export type Cat = (typeof CATS)[number][0];
export const isCat = (v: unknown): v is Cat => CATS.some(([k]) => k === v);
export const catName = (k: string) => CATS.find(([c]) => c === k)?.[1] ?? 'Other';

/** Who a cost can be shared with. A shared cost counts only gerz.dev's part (`share_percent`) in every sum; the full amount stays written down. */
export const PARTNER = 'Vero Photography';

/** How a line's amount is known. The same words as Vero's admin: from a script or a report (auto), typed in by Alex, worked out by the site (estimated), or read from the provider's own billing API for that month (synced, server/providers.ts). */
export type Flag = 'auto' | 'typed' | 'estimated' | 'synced';

/** Costs nearly every studio like this one has and no service of server/services.ts covers: named as missing in Spend vs make until a line is typed in for them. Only names: the amounts are Alex's. */
export const EXTRAS: [string, 'month' | 'year', Cat][] = [['Claude', 'month', 'ai'], ['Apple developer account', 'year', 'software']];
/** Each service of server/services.ts in its group. */
const BY_SERVICE: Record<string, Cat> = { vercel: 'hosting', neon: 'hosting', github: 'hosting', resend: 'email', improvmx: 'email', namecheap: 'domains', stripe: 'fees', ads: 'ads', openai: 'ai', meta: 'software' };
/** Words in a name, for a line typed in without a group. The first that fits wins. */
const WORDS: [Cat, RegExp][] = [
  ['ai', /\b(claude|anthropic|openai|chatgpt|gpt|elevenlabs|eleven labs|cursor|copilot|midjourney|gemini|perplexity|runway|suno|ai)\b/i],
  ['ads', /\b(ads|advertising|adwords|sponsored|promoted)\b/i],
  ['hosting', /\b(vercel|neon|supabase|aws|amazon web|cloudflare|netlify|render|railway|firebase|hosting|database|server|github|storage)\b/i],
  ['email', /\b(resend|improvmx|gmail|workspace|mailgun|postmark|sendgrid|e-?mail|mailbox)\b/i],
  ['domains', /\b(namecheap|godaddy|porkbun|domains?|dns|address)\b/i],
  ['fees', /\b(stripe|paypal|fees?|bank charge|wire)\b/i],
  ['software', /\b(apple|developer|google play|figma|adobe|canva|notion|fax|subscription|app|software|license|verified|zoom|calendly|1password)\b/i],
];
/** The group of a line: the one Alex chose, else its service's, else a guess from its name. */
export function catOf(label: string, service?: string | null, chosen?: string | null): Cat {
  if (isCat(chosen)) return chosen;
  if (service && BY_SERVICE[service]) return BY_SERVICE[service];
  return WORDS.find(([, w]) => w.test(label))?.[0] ?? 'other';
}
