import { uploading } from './unsaved';
/** How something is now that was changed somewhere else meanwhile, and which fields both changed (server/clash.ts). */
export interface Clash { now: Record<string, any>; fields: string[] }
export class ApiError extends Error { constructor(public status: number, message: string, public clash?: Clash) { super(message); } }
const KEEP = 12_000;
export function api<T = any>(path: string, body?: unknown): Promise<T> {
  // A small change still arrives when the page is being closed. Anything larger can't: it is an upload, which a pull on the Home Screen app waits for (unsaved.ts).
  const text = body === undefined ? '' : JSON.stringify(body), call = async (): Promise<T> => {
    let r: Response;
    try { r = await fetch(`/api/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: text.length < KEEP }); } catch { throw new ApiError(0, 'No connection. Check your internet and try again.'); }
    const data = await r.json().catch(() => { if (r.ok) throw new ApiError(0, 'No connection. Check your internet and try again.'); return {}; }); // An answer that breaks off midway is no answer.
    if (r.status === 401 && path.startsWith('admin/')) dispatchEvent(new Event('signed-out'));
    if (!r.ok) throw new ApiError(r.status, data.error ?? 'Something went wrong.', data.fields && data.now ? data : undefined);
    return data;
  };
  return text.length < KEEP ? call() : uploading(call);
}
export const ago = (iso: string) => {
  const s = (Date.now() - +new Date(iso)) / 1000;
  if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)} min`; if (s < 86400) return `${Math.floor(s / 3600)} h`; if (s < 604800) return new Date(iso).toLocaleDateString('en-US', { weekday: 'short' });
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
export const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;
export const STAGES: [string, string][] = [['new', 'New'], ['talking', 'Talking'], ['quoted', 'Quoted'], ['won', 'Client'], ['lost', 'Not now']];
/** The subject of an idea is its first 60 characters. This ends it at a word. */
export const subjectOf = (s: string) => { const t = (s || '(no subject)').replace(/^Your idea: /, ''); return s?.startsWith('Your idea: ') && t.length >= 58 ? `${t.replace(/[\s.,;:!?]*\s\S*$/, '')}…` : t; };
