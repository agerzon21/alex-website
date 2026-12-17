/* How large files may be, for the browser and the server alike. */

/** Vercel takes 4.5 MB at once, and a file grows by a third on its way. So it travels in pieces of this size, and whatever is smaller in one. */
export const PIECE = 3_000_000;
/** One file. Enough for a logo in print quality, a brochure or a few seconds of film. */
export const LARGEST = 25_000_000;
/** What one client may keep in one project. The whole database holds 1 GB on Neon's free plan. */
export const PROJECT = 100_000_000;
