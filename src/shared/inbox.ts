/** The inbox's two dropdowns (src/admin/Inbox.tsx, server/app.ts). Where a conversation came from, as server/same.ts CHANNEL names it: a Google lead is the form inside a Google ad. */
export const ORIGIN_NAMES = { email: 'Email', whatsapp: 'WhatsApp', instagram: 'Instagram', site: 'Form', google: 'Google lead form', portal: 'Client portal', care: 'Care' } as const;
export const ORIGINS = Object.keys(ORIGIN_NAMES);
/** What is in Unrelated (the folder 'junk'), server/sort.ts. A thread there without a kind is spam. */
export const KIND_NAMES = { spam: 'Spam', personal: 'Personal', accounts: 'Accounts & notices', other: 'Other' } as const;
export type Kind = keyof typeof KIND_NAMES;
export const KINDS = Object.keys(KIND_NAMES) as Kind[];
/** A few words under each in the menu of a conversation. */
export const KIND_HINTS: Record<Kind, string> = { spam: 'Sales offers, scams, robots', personal: 'Friends, family, your own tests', accounts: 'Codes, receipts, filings, banks', other: 'Anything else that needs no answer' };
