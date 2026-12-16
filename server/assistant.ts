import type { Fact, Proposal, Request as Asked } from '../src/shared/platform.js';
import * as agent from './agent.js';
import { one, q } from './db.js';
import { Fail, str } from './util.js';

/** What the platform asks of the assistant (server/agent.ts). Until a job exists there, it answers in a plain sentence. */
interface Jobs {
  readFacts(personId: number): Promise<Fact[]>;
  askMissing(personId: number): Promise<{ text: string }>;
  draftProposal(personId: number): Promise<Partial<Proposal>>;
  triage(requestId: number): Promise<{ level: Asked['level']; reason: string; plan: string }>;
}
export async function assistant<K extends keyof Jobs>(job: K, id: number): Promise<Awaited<ReturnType<Jobs[K]>>> {
  const f = (agent as unknown as Partial<Jobs>)[job];
  if (typeof f !== 'function') throw new Fail(503, "The assistant can't do this yet.");
  return (await f(id)) as Awaited<ReturnType<Jobs[K]>>;
}

/** The assistant's first look at a new request. Alex sees it; the client never does. */
export async function look(requestId: number) {
  const t = await assistant('triage', requestId), level = ['simple', 'alex', 'flagged'].includes(t?.level ?? '') ? t.level : 'alex';
  await q(`UPDATE requests SET level = $2, reason = $3, plan = $4 WHERE id = $1 AND level IS NULL`, [requestId, level, str(t?.reason, 1000) || null, str(t?.plan, 4000) || null]);
}
/** Reads the conversations and keeps what they say. What a client or Alex wrote down is never replaced by a guess. */
export async function gather(personId: number, keys: string[]) {
  for (const f of await assistant('readFacts', personId)) if (keys.includes(f?.key) && str(f.value, 1000)) await q(`INSERT INTO facts (person_id, key, value, "by") VALUES ($1,$2,$3,$4)
    ON CONFLICT (person_id, key) DO UPDATE SET value = EXCLUDED.value, "by" = EXCLUDED."by", updated_at = now() WHERE facts."by" = 'assistant' AND facts.value <> EXCLUDED.value`, [personId, f.key, str(f.value, 1000), f.by === 'client' ? 'client' : 'assistant']);
}
/** A project's person, for emails. */
export const personOf = (projectId: number) => one(`SELECT h.id::int, h.email, COALESCE(h.name, '') AS name FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [projectId]);
