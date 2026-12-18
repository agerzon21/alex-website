/**
 * The assistant under the reply box: one conversation with it for each conversation with a client (server/aside.ts, src/admin/Aside.tsx).
 * It answers, suggests a text for the box and offers what could be saved. It never sends, and nothing is saved or put into the box without Alex's press.
 */
export type AsideState = 'open' | 'saved' | 'no';
export type AsideOffer =
  /** An answer for the price list of questions. `was` is what is saved now. */
  | { type: 'fact'; key: string; name: string; value: string; was: string | null; state: AsideState }
  /** Something to remember about this client. `text` is null when it was removed meanwhile. */
  | { type: 'memory'; id: number; text: string | null; state: AsideState };
export interface AsideSuggestion {
  draft: number; text: string; /** The draft's notes, the flags for prices and days first. */ used: { ask?: string[] } & Record<string, unknown>;
  mode: 'change' | 'new'; status: 'waiting' | 'used' | 'dropped';
}
export interface AsideLine { id: number; who: 'me' | 'assistant'; text: string; offers: AsideOffer[]; /** Prices and days in the answer that neither the site nor Alex named. */ notes: string[]; suggestion: AsideSuggestion | null; created_at: string }
/*
 * GET  admin/threads/:id/aside                      -> { talk: AsideLine[] }
 * POST admin/threads/:id/aside       {ask, text}    -> { talk: [Alex's line, the answer] }. `text` is what stands in the reply box now.
 * POST admin/threads/:id/aside/use   {line}         -> AsideLine. The suggestion goes into the box; Undo there brings the old text back.
 * POST admin/threads/:id/aside/drop  {line}         -> AsideLine
 * POST admin/threads/:id/aside/offer {line, n, do}  -> AsideLine. do: 'yes' saves, 'no' leaves it out.
 */
