import 'server-only';

import { compileRules, solve } from '@/shared/timing';
import type { CompileOutput, SolveResult } from '@/shared/timing';

import { checkManifest } from './check';
import type { ReleaseRepos } from './deps';
import { PublishLimitError } from './limits';
import type { BuildLimits } from './limits';
import type { Manifest, ManifestOptions } from './manifest';
import { readManifest } from './manifest';
import { buildStats } from './stats';
import type { BuildStats } from './stats';
import { compileInput, compileProblems, contradictionOf } from './timing';
import type { BlockedBuild } from './types';

/**
 * What the pre-write part of a release found: the data stops it (`blocked`, with every
 * problem), or it is `ready` to be written. Both carry the manifest they were made from. Either way `pendingRuleIds` lists the rules whose
 * dates are saved as text but not normalized yet, which add no bound and block nothing (empty
 * when the data stopped the release before solving).
 */
export type ReleasePlan =
  | {
      readonly status: 'blocked';
      readonly outcome: BlockedBuild;
      readonly manifest: Manifest;
      readonly pendingRuleIds: readonly string[];
    }
  | {
      readonly status: 'ready';
      readonly manifest: Manifest;
      readonly compiled: CompileOutput;
      readonly solved: SolveResult;
      readonly stats: BuildStats;
      readonly pendingRuleIds: readonly string[];
    };

/** Every included event is in exactly one group (plan 7.5; ADR 0002: a check foreign keys cannot make). */
function assertEveryEventInOneGroup(manifest: Manifest, compiled: CompileOutput): void {
  const seen = new Set<string>();
  for (const eventId of compiled.groups.flatMap((group) => group.eventIds)) {
    if (seen.has(eventId)) {
      throw new RangeError(`Event ${eventId} is in more than one group`);
    }
    seen.add(eventId);
  }
  const missing = manifest.events.filter(({ row }) => !seen.has(row.id));
  if (missing.length > 0 || seen.size !== manifest.events.length) {
    throw new RangeError(
      `The groups do not cover the events of the release exactly (${String(missing.length)} missing, ${String(seen.size)} of ${String(manifest.events.length)} covered)`,
    );
  }
}

/**
 * Plan 7.5 steps 2 to 5, which write nothing: the manifest of ready items, the reference and
 * rich-text checks, then compile, group, and solve. It is the one place these steps are run:
 * `buildRelease` continues from a `ready` plan and writes the candidate, and the workspace
 * check (`checkWorkspace`) only reports what the plan found.
 *
 * With `limits`, the group-size limit is checked after compiling and before solving, and the
 * runtime limit between stages (see `BuildLimits`). Either throws `PublishLimitError`. With
 * `options.includeDrafts` the plan holds the drafts too (the author's preview, M70); a publish
 * and the workspace check never pass it.
 */
export async function planRelease(
  repos: ReleaseRepos,
  limits?: BuildLimits,
  options?: ManifestOptions,
): Promise<ReleasePlan> {
  const manifest = await readManifest(repos, options);
  limits?.checkRuntime();
  const problems = checkManifest(manifest);
  if (problems.length > 0) {
    return {
      status: 'blocked',
      outcome: { status: 'blocked', reason: 'validation', problems },
      manifest,
      pendingRuleIds: [],
    };
  }

  // The compiler's own refusals are checked after the references, so a missing event is not
  // reported twice.
  const compiled = compileRules(compileInput(manifest));
  const unusable = compileProblems(manifest, compiled);
  if (unusable.length > 0) {
    return {
      status: 'blocked',
      outcome: { status: 'blocked', reason: 'validation', problems: unusable },
      manifest,
      pendingRuleIds: [],
    };
  }

  limits?.checkRuntime();
  const size = buildStats(compiled);
  if (limits !== undefined && size.largestGroupPoints > limits.maxGroupPoints) {
    throw new PublishLimitError('group_points', size.largestGroupPoints, limits.maxGroupPoints);
  }

  const solveStarted = performance.now();
  const solved = solve(compiled);
  const stats: BuildStats = { ...size, solveMs: performance.now() - solveStarted };
  const conflicts = solved.groups.flatMap((group) =>
    group.status === 'inconsistent' ? [contradictionOf(manifest, compiled, group)] : [],
  );
  if (conflicts.length > 0) {
    return {
      status: 'blocked',
      outcome: { status: 'blocked', reason: 'contradiction', problems: conflicts },
      manifest,
      pendingRuleIds: solved.pendingRuleIds,
    };
  }
  assertEveryEventInOneGroup(manifest, compiled);
  return {
    status: 'ready',
    manifest,
    compiled,
    solved,
    stats,
    pendingRuleIds: solved.pendingRuleIds,
  };
}
