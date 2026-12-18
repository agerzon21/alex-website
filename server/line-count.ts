import { one } from './db.js';
import { TZ } from './next.js';

/** Small changes a month while nothing else is set for a project. CARE.md: "1 or 2 changes" for a website, "about 2" for the others. Alex decides. */
export const USUAL_CHANGES = 2;
/**
 * The small changes of a project in this month, New York time: what the assistant sorted as simple, from the portal or the client's own site, unless Alex said no or answered without a change.
 * `not`: a request that is being judged right now, and so doesn't count against itself.
 */
export async function changes(project: number, not = 0): Promise<{ included: number; used: number; left: number; extra: number | null }> {
  const r = await one(`SELECT COALESCE(p.line_changes, $3)::int AS included, p.line_extra AS extra, (SELECT count(*) FROM requests r WHERE r.project_id = p.id AND r."by" = 'client' AND r.level = 'simple' AND r.status NOT IN ('declined','answered') AND r.id <> $2
      AND (r.created_at AT TIME ZONE '${TZ}') >= date_trunc('month', now() AT TIME ZONE '${TZ}'))::int AS used FROM projects p WHERE p.id = $1`, [project, not, USUAL_CHANGES]);
  const included = r?.included ?? USUAL_CHANGES, used = r?.used ?? 0;
  return { included, used, left: Math.max(0, included - used), extra: r?.extra ?? null };
}
