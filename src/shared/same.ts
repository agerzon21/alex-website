/** Whether two values say the same. Empty is empty, spaces at the ends don't count, and neither does the order inside an object. */
const flat = (v: unknown) => JSON.stringify(v ?? '', (_, x) => (typeof x === 'string' ? x.trim() : x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
export const same = (a: unknown, b: unknown) => flat(a) === flat(b);
