import 'server-only';

import { hashJson } from '@/server/helpers/canonical-hash';
import type { NewReleaseItem } from '@/server/repo/releases';
import { NORMALIZER_VERSION } from '@/shared/calendar';
import { CONVENTIONS_VERSION } from '@/shared/conventions';
import { compareText } from '@/shared/helpers';
import { COMPILER_VERSION, SOLVER_VERSION, compileRules, solve } from '@/shared/timing';
import type { CompileOutput } from '@/shared/timing';

import { checkManifest } from './check';
import type { ReleaseDeps } from './deps';
import { PublishLimitError } from './limits';
import type { BuildLimits } from './limits';
import type { Manifest } from './manifest';
import { readManifest } from './manifest';
import { writeResults } from './results';
import { searchDocuments } from './search';
import { buildStats } from './stats';
import { compileInput, compileProblems, contradictionOf } from './timing';
import type { BuildOutcome, BuildWarning } from './types';

/** What the author asks for: the release this one follows (the live one, or none), and notes. */
export interface BuildRequest {
  readonly parentReleaseId: string | null;
  readonly notes: string | null;
  /** Without it, nothing is limited (the publish service always passes it). */
  readonly limits?: BuildLimits;
}

/** The revision of every item the release pins, in a stable order (`release_items`). */
function releaseItems(manifest: Manifest): NewReleaseItem[] {
  const items: NewReleaseItem[] = [
    ...manifest.entities.map(({ row, version }) => ({
      item_type: 'entity' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.events.map(({ row, version }) => ({
      item_type: 'event' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.participations.map(({ row, version }) => ({
      item_type: 'participation' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.rules.map(({ row, version }) => ({
      item_type: 'timing_rule' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.sources.map(({ row, version }) => ({
      item_type: 'source' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.places.map(({ row, version }) => ({
      item_type: 'place' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.readingPaths.map(({ row, version }) => ({
      item_type: 'reading_path' as const,
      item_id: row.id,
      revision: version.revision,
    })),
    ...manifest.comparisons.map(({ row, version }) => ({
      item_type: 'featured_comparison' as const,
      item_id: row.id,
      revision: version.revision,
    })),
  ];
  return items.sort(
    (a, b) => compareText(a.item_type, b.item_type) || compareText(a.item_id, b.item_id),
  );
}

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
 * Builds a release candidate from the workspace (plan 7.5 steps 2 to 6): the manifest of ready
 * items, the reference and rich-text checks, then compile, group, and solve, reusing the stored
 * result of every group whose timing inputs did not change.
 *
 * It returns `blocked` (with every problem) when the author's data stops the release, and then
 * writes nothing: all checking and solving happen before the first write. A candidate that is
 * only partly written because of a crash is harmless, because it has no number and no
 * publication time, so readers cannot reach it (M22 moves the pointer to a candidate). It does
 * not record an operation, advance the pointer, or purge a cache: `publish` does (M22).
 *
 * With `request.limits`, the group-size limit is checked after compiling and before solving,
 * and the runtime limit between stages (see `BuildLimits`). Either throws `PublishLimitError`
 * before anything is written.
 *
 * Write order: graph artifacts and component results (each result with its events and
 * explanations in one transaction), then the candidate row, its items, and its search
 * documents, and last the links to the results, which freeze them.
 */
export async function buildRelease(
  deps: ReleaseDeps,
  request: BuildRequest,
): Promise<BuildOutcome> {
  const limits = request.limits;
  const manifest = await readManifest(deps.repos);
  limits?.checkRuntime();
  const problems = checkManifest(manifest);
  if (problems.length > 0) {
    return { status: 'blocked', reason: 'validation', problems };
  }

  // The compiler's own refusals are checked after the references, so a missing event is not
  // reported twice.
  const compiled = compileRules(compileInput(manifest));
  const unusable = compileProblems(manifest, compiled);
  if (unusable.length > 0) {
    return { status: 'blocked', reason: 'validation', problems: unusable };
  }

  limits?.checkRuntime();
  const stats = buildStats(compiled);
  if (limits !== undefined && stats.largestGroupPoints > limits.maxGroupPoints) {
    throw new PublishLimitError('group_points', stats.largestGroupPoints, limits.maxGroupPoints);
  }

  const solved = solve(compiled);
  const conflicts = solved.groups.flatMap((group) =>
    group.status === 'inconsistent' ? [contradictionOf(manifest, compiled, group)] : [],
  );
  if (conflicts.length > 0) {
    return { status: 'blocked', reason: 'contradiction', problems: conflicts };
  }
  assertEveryEventInOneGroup(manifest, compiled);

  limits?.checkRuntime();
  const results = await writeResults(deps, compiled, solved);

  const items = releaseItems(manifest);
  const versions = {
    conventions_version: CONVENTIONS_VERSION,
    normalizer_version: NORMALIZER_VERSION,
    compiler_version: COMPILER_VERSION,
    solver_version: SOLVER_VERSION,
  };
  const { releases } = deps.repos;
  const release = await releases.insertCandidate({
    ...versions,
    input_hash: hashJson({ versions, items }),
    parent_release_id: request.parentReleaseId,
    notes: request.notes,
  });
  await releases.addItems(release.id, items);
  await releases.addSearchDocuments(
    searchDocuments(manifest).map((document) => ({ ...document, release_id: release.id })),
  );
  await releases.linkComponents(release.id, results.resultIds);

  const warnings: BuildWarning[] = solved.pendingRuleIds.map((ruleId) => ({
    code: 'normalization_pending',
    ruleId,
    message: `Timing rule ${ruleId} has a date whose normalization is pending, so it adds no bound`,
  }));
  return {
    status: 'built',
    releaseId: release.id,
    reusedResultIds: results.reusedResultIds,
    newResultIds: results.newResultIds,
    warnings,
    stats,
  };
}
