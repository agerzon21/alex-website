/**
 * The assistant beside every admin page: shared shapes for server/helper.ts and src/admin/Helper.tsx.
 * It is bound to one person, or to nobody ("Everything"). What it remembers lives in two places that never mix:
 * 'client' belongs to one person and is read only for them; 'general' is read by every assistant.
 */
export type Scope = 'client' | 'general';
export type Sort = 'fact' | 'rule' | 'style';
export interface Memory { id: number; scope: Scope; kind: Sort; text: string; status: 'active' | 'proposed' | 'off'; /** Whose it is, when it belongs to one person. */ person: { id: number; name: string } | null }

/** Something Alex can do with one press. The server checks each one; nothing happens until Alex presses. */
export type Action =
  | { do: 'fact'; key: string; name: string; value: string; was: string | null }
  | { do: 'step'; project_id: number; project: string; title: string; detail: string; who: 'me' | 'client'; due_on: string | null }
  | { do: 'event'; project_id: number | null; title: string; kind: 'call' | 'other'; day: string; time: string | null }
  | { do: 'proposal' }
  | { do: 'reply'; thread: number; text: string }
  | { do: 'open'; person_id: number; name: string }
  // From a result of Claude Code (server/build.ts). `thread` of a reply is 0 when there is no conversation yet.
  | { do: 'show'; project_id: number; title: string; note: string; url: string; /** What they wanted changed. The result is the new version of it, not a second thing. */ again?: number }
  | { do: 'done'; step_id: number; title: string; /** Whether the client sees this step. */ seen: boolean }
  | { do: 'request'; request_id: number; title: string };
export type Offer = { type: 'memory'; memory: Memory | null } | { type: 'action'; action: Action; done: boolean };
/** Always an estimate: without its reasons and what is still unknown it isn't shown. */
export interface Estimate { size: string; cost: string; time: string; worth: string; reasons: string[]; unknown: string[] }
export interface Line { id: number; who: 'me' | 'assistant'; text: string; estimate: Estimate | null; offers: Offer[]; created_at: string }

/** GET admin/helper?page=&id= */
export interface HelperPage { person: { id: number; name: string } | null; talk: Line[]; /** The person's memory, what waits for a yes first. Empty for "Everything". */ memory: Memory[] }
/*
 * POST admin/helper         {page, id, person, ask, text}   -> {person, talk: the two new lines}. `person` is who Alex sees at the top; if the page belongs to somebody else by now, nothing is asked.
 * POST admin/helper/offer   {line, n, do}                   -> Line. do: 'yes' | 'no' | 'client' | 'general' for a memory, 'done' for an action
 * POST admin/helper/memory  {person, id?, text?, status?}   -> {memory}
 */
