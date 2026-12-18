import { DEMOS } from './demos.js';
import { CALL, EXTRAS, type Pack } from './scope.js';
import { PACKAGES, RUNS, SEO_NAME } from '../site/pricing.js';

/** Everything gerz.dev offers has a demo under the same name as in the price list, so the admin can link to it. The build stops otherwise (prerender.ts). */
export function demoGaps(): string[] {
  const named: [string, string][] = [...([['website', PACKAGES[0].name], ['brain', PACKAGES[1].name], ['runs', RUNS.name], ['app', PACKAGES[2].name]] as [Pack, string][]), ...EXTRAS.map((x): [string, string] => [x.key, x.name]), ...CALL.map((x): [string, string] => [x.slug, x.what]), ['seo', SEO_NAME]];
  return named.flatMap(([slug, name]) => (!DEMOS[slug] ? [`${slug} has no demo in src/shared/demos.ts`] : DEMOS[slug].title !== name ? [`the demo ${slug} is called "${DEMOS[slug].title}", the price list says "${name}"`] : []));
}
