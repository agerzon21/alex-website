/**
 * The visitor's US state, for a few words on the pages for ads and on /photographers ("wherever you are in Ohio"). Alex, December 18, 2026: clients come from
 * all over, so a line may name where the visitor is, never as if we were there. The server reads it from Vercel's guess for the address (server/where.ts);
 * it is never stored, logged or put in an address. Outside the US, or when Vercel can't tell, every page keeps its usual words.
 */
export const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const NAMES = new Set(Object.values(STATES));

/** The state's name from Vercel's country and region codes: only in the US, and only a real state or DC. Anything else is null. */
export const stateOf = (country: string | null | undefined, region: string | null | undefined): string | null => {
  const code = (region ?? '').trim().toUpperCase();
  return (country ?? '').trim().toUpperCase() === 'US' && /^[A-Z]{2}$/.test(code) && Object.prototype.hasOwnProperty.call(STATES, code) ? STATES[code] : null;
};

/** A name the server could have sent, or null. The page checks what it got before it writes it. */
export const isState = (s: unknown): s is string => typeof s === 'string' && NAMES.has(s);

/** The words with `{in}` filled: "in Ohio", "in the District of Columbia". A name of two or three words stays on one line, also at 320 wide. */
export const inState = (words: string, state: string) => { const one = state.replace(/ /g, '\u00a0'); return words.replace(/\{in\}/g, state === STATES.DC ? `the ${one}` : one); };
