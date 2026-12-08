import 'server-only';

import type { PublicDeps } from '@/server/public/deps';
import type { Scenario } from '@/server/public/testing/memory-public';
import { planRelease } from '@/server/release/plan';
import type { ReleasePlan } from '@/server/release/plan';
import type { PublishedRelease } from '@/server/repo/public-release';
import { previewRelease } from '@/server/repo/public-release';

import { createPreviewRepos } from '../repos';
import type { PreviewFiles } from '../repos';

/** The roles a scenario's pages name (a release reads them live, so a plan does not hold them). */
const SCENARIO_ROLES = ['combatant', 'companion', 'witness', 'subject', 'participant'];

/** A plan of the scenario's workspace that is ready, as a publish would find it (or a test fails). */
export async function readyPlanOf(scenario: Scenario, includeDrafts = false) {
  const plan: ReleasePlan = await planRelease(scenario.world.deps.repos, undefined, {
    includeDrafts,
  });
  if (plan.status !== 'ready') {
    throw new Error(
      `the scenario's workspace is blocked: ${JSON.stringify(plan.outcome).slice(0, 300)}`,
    );
  }
  return plan;
}

/**
 * The preview over the workspace of a scenario built by the real builder: the plan of the same
 * rows that the builder pinned for release 1, read through `PublicRepos` in memory. The roles
 * and the files are the scenario's own.
 */
export async function previewOfScenario(
  scenario: Scenario,
  files: PreviewFiles = { download: () => Promise.resolve(null) },
): Promise<{ readonly deps: PublicDeps; readonly release: PublishedRelease }> {
  const roles = await scenario.deps.repos.content.roles(SCENARIO_ROLES);
  const repos = createPreviewRepos(await readyPlanOf(scenario), {
    roles: roles,
    files,
  });
  return { deps: { repos, cursorKey: scenario.deps.cursorKey }, release: previewRelease() };
}
