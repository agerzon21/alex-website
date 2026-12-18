import { WAYS, WAY_NAMES, type Ways } from '../src/shared/pay.js';
import { one, q, type Row } from './db.js';
import { Fail, str } from './util.js';

/** Where else clients can send money: one setting, for every client's page and for the assistant. Empty means "not yet", which is how Zelle starts. */
export const ways = async (): Promise<Ways> => ({ ...WAYS, ...((await one(`SELECT value FROM settings WHERE key = 'pay_ways'`))?.value ?? {}) });
/** A handle, a phone number or an address: short, one line, and nothing that could be read as a link or a tag. */
const handle = (v: unknown, name: string) => { const s = str(v, 80).replace(/\s+/g, ' ').trim(); if (s && !/^[\p{L}\p{N} @$+().,_'-]{1,60}$/u.test(s)) throw new Fail(400, `${name}: only a handle, a phone number or an email address.`); return s; };
/** admin/ways: what is set, and changing it. */
export async function payWays(b: Row | null): Promise<{ ways: Ways }> {
  if (b) {
    const now = await ways(), next = Object.fromEntries(WAY_NAMES.map(([k, name]) => [k, k in b ? handle(b[k], name) : now[k]])) as unknown as Ways;
    await q(`INSERT INTO settings (key, value) VALUES ('pay_ways', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
  }
  return { ways: await ways() };
}
/** For the assistant (agent.ts): the same facts as lines. Handles only for somebody who accepted a proposal; everybody else only hears that the ways exist. */
export async function waysFor(signed: boolean | 'alex'): Promise<string> {
  const w = await ways(), set = WAY_NAMES.filter(([k]) => w[k]), names = WAY_NAMES.map(([, n]) => n).join(', ').replace(/, ([^,]*)$/, ' or $1');
  const two = `With two prices, the price in the proposal is the one for ${names}, and paying by card costs a little more, by exactly what the card company keeps; their page shows both, card first. Always call it "the card price" and the other the lower price for paying another way, never a fee or a surcharge.`;
  if (signed === 'alex') return `# How clients pay (Alex's own handles: answer Alex with them directly)\n${WAY_NAMES.map(([k, n]) => `- ${n}: ${w[k] || 'not set up yet'}`).join('\n')}\n- Card: the client pays on their own page; card payments show by themselves. ${two} A client whose payments "open soon" can't pay by card until Alex opens them on the client's page. A handle goes only to a client who accepted a proposal. Change the handles under Money, Other ways to pay.`;
  if (!signed) return `# How clients pay\nOnce they accept a proposal, they can pay on their own page at gerz.dev, by card or by ${names}. ${two} Never give a payment handle or account to somebody who hasn't accepted a proposal: say the details are on their page once they do.`;
  return `# How clients pay (they accepted a proposal, so you may name these)\n${WAY_NAMES.map(([k, n]) => `- ${n}: ${w[k] || 'not set up yet. Say Alex sends the details, and tell Alex.'}`).join('\n')}\n- Card: on their own page at gerz.dev/login, under Payments. There is no handle to give.\n${set.length ? 'Ask them to write their proposal number (G-...) or project name with the payment, so it can be matched. ' : ''}${two} If their page says payment opens soon, nothing can be paid yet, by any way: say so, and that Alex tells them when it opens.`;
}
