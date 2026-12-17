/** Answers of Alex's that the assistant may take as an example: shared shapes for server/samples.ts and src/admin/Samples.tsx. */
export const SAMPLE_KINDS = { first: 'First answer', price: 'Price question', follow: 'Follow-up', call: 'Finding a time', no: 'Saying no', trouble: 'Something went wrong', other: 'Something else' } as const;
export type SampleKind = keyof typeof SAMPLE_KINDS;
export const kindOfSample = (v: unknown): SampleKind => (Object.keys(SAMPLE_KINDS).includes(v as string) ? (v as SampleKind) : 'other');
/** More than this would not make the next draft better, and nobody reads through it any more. */
export const MOST_SAMPLES = 30;
/** `asked` is what they wanted, `reply` what Alex answered, both without anything that says who it was. */
export interface Sample { id: number; kind: SampleKind; asked: string; reply: string; status: 'active' | 'off'; created_at: string }
/** What Alex sees before saving. `alone`: the assistant couldn't look at it, so only the fixed rules did, and why. */
export interface Draft { kind: SampleKind; asked: string; reply: string; alone: string }
/*
 * POST admin/samples/clean    {message}                       -> Draft. Nothing is saved yet
 * POST admin/samples          {message, kind, asked, reply}   -> {id, out}. `out`: what the rules took out of it once more
 * POST admin/samples/ID       {kind?, asked?, reply?, status?} -> {id, out}
 * POST admin/samples/ID/remove, POST admin/samples/no {message}: don't suggest this one again
 * GET  admin/knowledge        has them all under `samples`; GET admin/threads/ID says which email is one, and which one to suggest
 */
