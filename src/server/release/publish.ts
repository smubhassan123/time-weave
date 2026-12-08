import 'server-only';

import { createStageTimer } from '@/server/helpers/stage-timer';
import type { StageTimer } from '@/server/helpers/stage-timer';
import type { JsonObject, Repositories } from '@/server/repo';
import type { Json } from '@/shared/types';

import { buildRelease } from './build';
import type { ReleaseDeps } from './deps';
import { PublishLimitError } from './limits';
import type { BuildLimits, PublishLimits } from './limits';
import type { BuildOutcome, BuildWarning } from './types';

export interface PublishDeps extends ReleaseDeps {
  readonly operations: Pick<Repositories['operations'], 'start' | 'finish'>;
  readonly siteState: Pick<Repositories['siteState'], 'get' | 'advance'>;
  readonly limits: PublishLimits;
  /** Drops the caches of the release-independent routes after the pointer moves (plan 7.5 step 8). */
  readonly purgeCache: () => void | Promise<void>;
  /** Milliseconds since the epoch: the publish's clock for its duration, its deadline, and `finished_at`. */
  readonly now: () => number;
  /**
   * Times the stages of the publish. The operation's report holds them (`timings`) on every
   * ending, so they outlast the logs. Without one the publish keeps its own.
   */
  readonly timer?: StageTimer;
}

export interface PublishRequest {
  readonly notes: string | null;
}

/** Something the author should know about a publish that went through. */
export type PublishWarning =
  | BuildWarning
  | {
      /** The release is live; only the cache purge failed, and `/releases/current` may lag for a minute. */
      readonly code: 'cache_purge_failed';
      readonly message: string;
    };

export type PublishFailureReason = 'resource_limit' | 'stale_parent' | 'processing_error';

/**
 * How a publish ended. Every expected ending is returned, not thrown (plan 7.5): the operation
 * row records the same ending, and the pointer moves only in `published`.
 * - `published`: the release is live as release `number`.
 * - `blocked`: the author's data stops the release (plan 7.5 step 5); the problems are listed.
 * - `failed`: nothing is wrong with the data. A limit was reached (`resource_limit`), another
 *   publish moved the pointer first (`stale_parent`), or something crashed (`processing_error`).
 *   The current release stays in place.
 */
export type PublishOutcome =
  | {
      readonly status: 'published';
      readonly operationId: string;
      readonly releaseId: string;
      readonly number: number;
      readonly warnings: readonly PublishWarning[];
    }
  | (Extract<BuildOutcome, { status: 'blocked' }> & { readonly operationId: string })
  | {
      readonly status: 'failed';
      readonly operationId: string;
      readonly reason: PublishFailureReason;
      readonly message: string;
      /** What the operation recorded. */
      readonly report: JsonObject;
    };

const timestamp = (deps: PublishDeps) => new Date(deps.now()).toISOString();

/** The runtime deadline: checked between stages, so it cannot interrupt a solve (see `BuildLimits`). */
function limitsOf(deps: PublishDeps, started: number): BuildLimits {
  return {
    maxGroupPoints: deps.limits.maxGroupPoints,
    checkRuntime: () => {
      const elapsed = deps.now() - started;
      if (elapsed > deps.limits.maxRuntimeMs) {
        throw new PublishLimitError('runtime_ms', elapsed, deps.limits.maxRuntimeMs);
      }
    },
  };
}

/** What a crash or a limit becomes: a resource failure for a limit, a processing failure otherwise. */
function failureOf(error: unknown): {
  reason: 'resource_limit' | 'processing_error';
  message: string;
  detail: JsonObject;
} {
  if (error instanceof PublishLimitError) {
    return {
      reason: 'resource_limit',
      message: error.message,
      detail: { limit: error.limit, value: error.value, max: error.max },
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { reason: 'processing_error', message, detail: {} };
}

/**
 * Plan 7.5: a publish request, from start to the live pointer. It records an operation, builds
 * the candidate (`buildRelease`), and has the database publish it in one transaction
 * (`advance_site_state`), which moves the pointer only while it still equals the candidate's
 * parent and finishes the operation as `succeeded`. Then it purges the caches of the
 * release-independent routes.
 *
 * Readers see the old release or the new one, never a mix, and every failure leaves the
 * current release in place: a crash before the pointer moves leaves at worst a candidate that
 * has no number and cannot be reached. A crash or a limit is never reported as a contradiction.
 * A failure of the cache purge does not undo the publish: it comes back as a warning.
 *
 * When the answer to the database call is lost, the operation may already be `succeeded`
 * and frozen; finishing it as failed then throws, and the original error is rethrown.
 */
export async function publish(deps: PublishDeps, request: PublishRequest): Promise<PublishOutcome> {
  const started = deps.now();
  const state = await deps.siteState.get();
  const parentReleaseId = state.current_release_id;
  const operation = await deps.operations.start({
    kind: 'publish',
    parent_release_id: parentReleaseId,
    notes: request.notes,
  });
  const durationMs = () => deps.now() - started;
  const limits = limitsOf(deps, started);
  const timer = deps.timer ?? createStageTimer();

  let published: Extract<PublishOutcome, { status: 'published' }>;
  try {
    const built = await buildRelease(deps, {
      parentReleaseId,
      notes: request.notes,
      limits,
      timer,
    });
    if (built.status === 'blocked') {
      await deps.operations.finish(operation.id, {
        status: 'blocked',
        failure_reason: built.reason,
        finished_at: timestamp(deps),
        // The problems are plain data, which their interface types cannot say.
        report: {
          durationMs: durationMs(),
          problems: built.problems as unknown as Json,
          timings: timer.timings(),
        },
      });
      return { ...built, operationId: operation.id };
    }

    limits.checkRuntime();
    const report: JsonObject = {
      // Measured just before the database call, which finishes the operation with this report.
      durationMs: durationMs(),
      groups: built.stats.groups,
      totalPoints: built.stats.totalPoints,
      totalEdges: built.stats.totalEdges,
      largestGroupPoints: built.stats.largestGroupPoints,
      largestGroupEdges: built.stats.largestGroupEdges,
      solveMs: built.stats.solveMs,
      reusedResults: built.reusedResultIds.length,
      newResults: built.newResultIds.length,
      warnings: built.warnings.map(({ code, ruleId, message }) => ({ code, ruleId, message })),
      // Up to the call below, which cannot report how long it took itself.
      timings: timer.timings(),
    };
    const advanced = await timer.time('advance', () =>
      deps.siteState.advance(built.releaseId, operation.id, report),
    );
    if (advanced.advanced) {
      published = {
        status: 'published',
        operationId: operation.id,
        releaseId: built.releaseId,
        number: advanced.number,
        warnings: built.warnings,
      };
    } else {
      const failedReport = {
        durationMs: durationMs(),
        releaseId: built.releaseId,
        currentReleaseId: advanced.current_release_id,
        timings: timer.timings(),
      };
      const message = 'Another publish moved the live release first. Nothing was changed.';
      await deps.operations.finish(operation.id, {
        status: 'failed',
        failure_reason: 'stale_parent',
        finished_at: timestamp(deps),
        report: failedReport,
      });
      return {
        status: 'failed',
        operationId: operation.id,
        reason: 'stale_parent',
        message,
        report: failedReport,
      };
    }
  } catch (error) {
    const { reason, message, detail } = failureOf(error);
    const report = { durationMs: durationMs(), message, ...detail, timings: timer.timings() };
    try {
      await deps.operations.finish(operation.id, {
        status: 'failed',
        failure_reason: reason,
        finished_at: timestamp(deps),
        report,
      });
    } catch {
      // The operation could not be finished (it may be finished already), so the first error is
      // the one worth reporting.
      throw error;
    }
    return { status: 'failed', operationId: operation.id, reason, message, report };
  }

  try {
    await deps.purgeCache();
    return published;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ...published,
      warnings: [
        ...published.warnings,
        { code: 'cache_purge_failed', message: `The cache purge failed: ${message}` },
      ],
    };
  }
}
