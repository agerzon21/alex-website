/**
 * What gerz.dev, its admin and the worker tell each other about changes that clients ask for. The worker lives in a private repository of its own
 * (docs/redesign/worker) and prepares, publishes and takes back changes. Nothing goes live without Alex's approval of that exact commit.
 */
export type WorkKind = 'request' | 'publish' | 'undo';
/** GET /api/admin/worker/:request. While the keys are missing, `on` is false and nothing else matters. */
export interface Work {
  on: boolean;
  /** What is going on right now, since when, and where to watch it. */
  now: WorkKind | null; since: string | null; url: string | null;
  /** Why the last try didn't work out. */
  problem: string | null;
  can: { /** Hand it to the assistant, or prepare it again. */ start: boolean; /** The commit that Undo would take back. */ undo: string | null };
  /** Something else went live after this preview was made, so it can't be published any more. Prepare it again. */
  stale: boolean;
}
/** What the worker reports, signed, to POST /api/worker/report. `attempt` names the one run it is about; every run is ended by one report only. */
export interface Report {
  kind: WorkKind; request: number; attempt: number; result: 'ready' | 'alex' | 'live' | 'undone' | 'failed'; verdict: 'allowed' | 'alex' | 'blocked' | null;
  commit: string | null; base: string | null; /** The commit that is live after this run. Also set when the files moved, but Vercel couldn't build them. */ head: string | null;
  preview_url: string | null; run: string | null; /** Why publishing stopped: base (something newer is live), commit, check (no mark of the checker), vercel, other. */ code: string | null;
  reason: string | null; warnings: string[]; changes: { file: string; before: string; after: string }[]; agent_note: string;
}
/** After this many minutes without a report, a run counts as failed. A report that comes later still counts if nothing else happened. */
export const SILENT_AFTER = 60;

/*
 * Routes, all POST bodies in JSON:
 *   GET  admin/worker/:request                  Work
 *   POST admin/worker/:request/start {plan?}    -> Work     prepares a preview, or a new one. `plan` is Alex's own instruction for the assistant
 *   POST admin/worker/:request/undo {commit}    -> Work     takes back exactly this published commit
 *   POST admin/requests/:id/approve {commit}                as before; with the worker on, it also starts publishing
 *   POST worker/report                                      from the worker, signed
 */
