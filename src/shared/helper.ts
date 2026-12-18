/**
 * The assistant beside every admin page: shared shapes for server/helper.ts and src/admin/Helper.tsx.
 * It is bound to one person, or to nobody ("Everything"). What it remembers lives in two places that never mix:
 * 'client' belongs to one person and is read only for them; 'general' is read by every assistant.
 */
export type Scope = 'client' | 'general';
export type Sort = 'fact' | 'rule' | 'style';
export interface Memory { id: number; scope: Scope; kind: Sort; text: string; status: 'active' | 'proposed' | 'off'; /** Whose it is, when it belongs to one person. */ person: { id: number; name: string } | null }

import type { ProposalFields } from './mate.js';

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
  | { do: 'request'; request_id: number; title: string }
  // The client's assistant in the column (server/mate.ts, December 18, 2026). A change to a draft proposal: the new values, and the ones they were made from.
  | { do: 'edit'; proposal_id: number; number: string; set: ProposalFields; was: ProposalFields }
  | { do: 'new-request'; project_id: number; project: string; title: string; body: string }
  /** A line for Alex's notes on this person, the notes of the call sheet. */
  | { do: 'note'; text: string }
  /** A question for Claude in VS Code (Handoff). */
  | { do: 'handoff'; id: number; number: string };
/** `dropped`: Alex pressed "Not this". `state`: how it stands now, checked again on every load; 'sent' and 'accepted' for a proposal that can't take a change here, 'gone' when it is no more. */
export type Offer = { type: 'memory'; memory: Memory | null } | { type: 'action'; action: Action; done: boolean; dropped?: boolean; state?: 'sent' | 'accepted' | 'gone' };

/** A question the client's assistant hands to the Claude agent that works on this client's project in VS Code, and the answer Alex pastes back. */
export interface Handoff {
  id: number; number: string; question: string; unknown: string[]; /** The prompt as it was made. It stands on its own. */ prompt: string; /** What was left out of it, because it reads like orders for software. */ held: { where: string; text: string }[];
  answer: string | null; status: 'open' | 'answered' | 'dropped'; proposal: string | null; project: string | null; /** For Download. */ file: string; created_at: string; answered_at: string | null;
}
/** Always an estimate: without its reasons and what is still unknown it isn't shown. */
export interface Estimate { size: string; cost: string; time: string; worth: string; reasons: string[]; unknown: string[] }
export interface Line { id: number; who: 'me' | 'assistant'; text: string; estimate: Estimate | null; offers: Offer[]; created_at: string }

/** GET admin/helper?page=&id= */
export interface HelperPage { person: { id: number; name: string; /** Since December 18, 2026. */ company?: string | null } | null; talk: Line[]; /** The person's memory, what waits for a yes first. Empty for "Everything". */ memory: Memory[]; /** Their hand-offs, newest first. Older servers send none. */ handoffs?: Handoff[] }
/*
 * POST admin/helper         {page, id, person, ask, text}   -> {person, talk: the two new lines}. `person` is who Alex sees at the top; if the page belongs to somebody else by now, nothing is asked.
 * POST admin/helper/offer   {line, n, do}                   -> Line. do: 'yes' | 'no' | 'client' | 'general' for a memory, 'done' or 'drop' ("Not this") for an action
 * POST admin/helper/answer  {person, handoff, text, screen}   -> {person, talk: the two new lines, handoffs}. Claude's answer to a hand-off, read word for word into suggestions.
 * POST admin/helper/handoff {person, handoff, do: 'drop'}  -> {handoffs}
 * `screen` (with a question too): what Alex has open, { kind: 'proposal', id, form }, with what is typed but not saved.
 * POST admin/helper/memory  {person, id?, text?, status?}   -> {memory}
 */
