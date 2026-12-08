import 'server-only';

import type { StageTimer } from '@/server/helpers/stage-timer';
import type { CheckResponse } from '@/shared/model';

import type { ReleaseRepos } from './deps';
import { planRelease } from './plan';
import type { ReleasePlan } from './plan';

/**
 * The workspace check (plan 7.2): a dry run of what a publish would hold, which is the ready
 * items (plan 7.5 steps 2 to 5, through `planRelease`). It writes nothing and records nothing.
 * Drafts are left out as they are in a release, so a draft's rules are not checked until it is
 * ready.
 *
 * The status is `invalid` when the data stops a release before the engine can run (a missing
 * reference, an incomplete image; `problems`), `contradiction` when the rules cannot all hold
 * (`contradictions`), and otherwise `consistent`. The rules still waiting for a date
 * normalization are listed in every case the engine ran in (`pendingRuleIds`).
 */
export async function checkWorkspace(
  repos: ReleaseRepos,
  timer?: StageTimer,
): Promise<CheckResponse> {
  return checkOfPlan(await planRelease(repos, undefined, timer === undefined ? {} : { timer }));
}

/** The check of a plan already made, for a caller that needs the plan as well. */
export function checkOfPlan(plan: ReleasePlan): CheckResponse {
  const pendingRuleIds = [...plan.pendingRuleIds];
  if (plan.status === 'ready') {
    return { status: 'consistent', problems: [], contradictions: [], pendingRuleIds };
  }
  const { outcome } = plan;
  return outcome.reason === 'validation'
    ? { status: 'invalid', problems: [...outcome.problems], contradictions: [], pendingRuleIds }
    : {
        status: 'contradiction',
        problems: [],
        contradictions: [...outcome.problems],
        pendingRuleIds,
      };
}
