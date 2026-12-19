/**
 * How Alex teaches the assistant to write (Alex, December 19, 2026): not by answering a question, but by changing its drafts.
 * The quick changes under the reply box, and what is kept of them (server/taught.ts). "Fix my writing" and a change of language teach nothing about how Alex writes.
 */
export const CHANGES: [label: string, how: string][] = [
  ['Shorter', 'Make it shorter, about half as long. Keep every answer, price and question that matters.'],
  ['Warmer', 'Make it warmer and friendlier, without hype or flattery.'],
  ['Simpler', 'Use simpler words and shorter sentences, so that someone who knows nothing about websites understands it.'],
  ['More formal', 'Make it more formal and polished, but still from one person, not a company.'],
  ['Fix my writing', 'Only fix spelling, grammar, punctuation and unclear sentences. Keep my words, tone, order and length.'],
];
/** One thing it learned, as the Assistant page lists it. Words in square brackets stand for details that were taken out. */
export interface Taught { id: number; kind: 'change' | 'edit' | 'alone'; ask: string; preset: boolean; gone: string[]; came: string[]; words_before: number; words_after: number; chat: boolean; created_at: string }
