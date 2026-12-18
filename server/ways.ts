import { LATER_NAMES, WAYS, WAY_NAMES, waysNamed, type Later, type Ways } from '../src/shared/pay.js';
import { one, q, type Row } from './db.js';
import { Fail, str } from './util.js';

/** Where else clients can send money: one setting, for every client's page and for the assistant. Empty means "not set up": all three start that way (src/shared/pay.ts). */
export const ways = async (): Promise<Ways> => ({ ...WAYS, ...((await one(`SELECT value FROM settings WHERE key = 'pay_ways'`))?.value ?? {}) });
/** A handle, a phone number or an address: short, one line, and nothing that could be read as a link or a tag. */
const handle = (v: unknown, name: string) => { const s = str(v, 80).replace(/\s+/g, ' ').trim(); if (s && !/^[\p{L}\p{N} @$+().,_'-]{1,60}$/u.test(s)) throw new Fail(400, `${name}: only a handle, a phone number or an email address.`); return s; };
/** Pay over time, lender by lender (src/shared/pay.ts `Later`): one setting beside the ways, off until Alex switches it on. Only a saved `true` counts. */
export const lenders = async (): Promise<Later> => { const v = (await one(`SELECT value FROM settings WHERE key = 'pay_later'`))?.value ?? {}; return Object.fromEntries(LATER_NAMES.map(([k]) => [k, v?.[k] === true])) as unknown as Later; };
/** admin/ways: what is set, and changing it. The handles and pay over time are saved apart, so changing one never writes the other. */
export async function payWays(b: Row | null): Promise<{ ways: Ways; later: Later }> {
  if (b && WAY_NAMES.some(([k]) => k in b)) {
    const now = await ways(), next = Object.fromEntries(WAY_NAMES.map(([k, name]) => [k, k in b ? handle(b[k], name) : now[k]])) as unknown as Ways;
    await q(`INSERT INTO settings (key, value) VALUES ('pay_ways', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
  }
  if (b && 'later' in b) {
    const l = b.later, now = await lenders();
    if (!l || typeof l !== 'object' || Array.isArray(l) || LATER_NAMES.some(([k]) => k in l && typeof l[k] !== 'boolean')) throw new Fail(400, 'Pay over time is on or off for each lender.');
    const next = Object.fromEntries(LATER_NAMES.map(([k]) => [k, k in l ? l[k] : now[k]]));
    await q(`INSERT INTO settings (key, value) VALUES ('pay_later', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
  }
  return { ways: await ways(), later: await lenders() };
}
/** For the assistant (agent.ts): the same facts as lines. Handles only for somebody who accepted a proposal; everybody else only hears that the ways exist. */
export async function waysFor(signed: boolean | 'alex'): Promise<string> {
  const w = await ways(), set = WAY_NAMES.filter(([k]) => w[k].trim()), names = waysNamed(w), off = WAY_NAMES.filter(([k]) => !w[k].trim()).map(([, n]) => n);
  // Only the ways that are set up are ever named. Two prices are two prices, never explained.
  const two = names
    ? `With two prices, their page shows the card price first and a lower price for paying another way (${names}), both before they accept. Say it just like that: "By card: $X. Paid another way (${names}): $Y, a lower price." Never call the difference a fee or a surcharge, and never explain why the card price is higher: they are simply two prices.`
    : 'No other way to pay is set up, so there is one price: the card price on their page. Never offer a lower price, another way to pay or a payment account, and never call any of it a fee or a surcharge.';
  if (signed === 'alex') return `# How clients pay (Alex's own handles: answer Alex with them directly)\n${set.map(([k, n]) => `- ${n}: ${w[k]}`).join('\n')}${off.length ? `\n- Not set up, so never named to clients: ${off.join(', ')}` : ''}\n- Card: the client pays on their own page; card payments show by themselves. ${two} A client whose payments "open soon" can't pay by card until Alex opens them on the client's page. A handle goes only to a client who accepted a proposal. Change the handles under Money, Other ways to pay.`;
  if (!signed) return `# How clients pay\nOnce they accept a proposal, they can pay on their own page at gerz.dev, by card${names ? ` or another way (${names})` : ''}. ${two}${names ? " Never give a payment handle or account to somebody who hasn't accepted a proposal: say the details are on their page once they do." : ''}`;
  return `# How clients pay (they accepted a proposal, so you may name these)\n${set.map(([k, n]) => `- ${n}: ${w[k]}`).join('\n')}${set.length ? '\n' : ''}- Card: on their own page at gerz.dev/login, under Payments. There is no handle to give.\n${set.length ? 'Ask them to write their proposal number (G-...) or project name with the payment, so it can be matched. ' : ''}${two} If their page says payment opens soon, nothing can be paid yet, by any way: say so, and that Alex tells them when it opens.`;
}
