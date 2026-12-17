import { handle } from '../server/app.js';

export const config = { maxDuration: 60 };
export const GET = handle;
export const HEAD = handle; // Only for the list Google fetches (server/clicks.ts): some programs look before they download.
export const POST = handle;
