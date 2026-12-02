import 'server-only';

import type { ServerEnv } from '@/server/env';

/**
 * The configurable limits of a publish (plan 13.3; ADR 0001). Reaching one fails the publish
 * with a resource reason and names the number. Nothing is truncated, and nothing is guessed
 * (plan 1.5, invariant 12).
 */
export interface PublishLimits {
  /** The most points in one group of connected events (a point is an event start or end). */
  readonly maxGroupPoints: number;
  /** The longest a publish may run, in milliseconds. It stays under the platform's time limit. */
  readonly maxRuntimeMs: number;
}

export const DEFAULT_PUBLISH_LIMITS: PublishLimits = {
  maxGroupPoints: 20_000,
  maxRuntimeMs: 60_000,
};

/** The defaults, with the values the environment sets (`PUBLISH_MAX_GROUP_POINTS`, `PUBLISH_MAX_RUNTIME_MS`). */
export function publishLimits(env: ServerEnv): PublishLimits {
  return {
    maxGroupPoints: env.publishMaxGroupPoints ?? DEFAULT_PUBLISH_LIMITS.maxGroupPoints,
    maxRuntimeMs: env.publishMaxRuntimeMs ?? DEFAULT_PUBLISH_LIMITS.maxRuntimeMs,
  };
}

/**
 * What `buildRelease` checks as it goes. `checkRuntime` throws `PublishLimitError` once the
 * time budget is spent. The check runs between stages, so it cannot interrupt a solve that is
 * already running: the solver is synchronous, and the group-size limit is what keeps one solve
 * short.
 */
export interface BuildLimits {
  readonly maxGroupPoints: number;
  readonly checkRuntime: () => void;
}

/** A limit was reached. It is a resource failure, never a contradiction in the author's data. */
export class PublishLimitError extends Error {
  override readonly name = 'PublishLimitError';
  readonly limit: 'group_points' | 'runtime_ms';
  /** What the publish reached. */
  readonly value: number;
  /** The configured limit. */
  readonly max: number;

  constructor(limit: 'group_points' | 'runtime_ms', value: number, max: number) {
    super(
      limit === 'group_points'
        ? `A group of connected events has ${String(value)} points, over the limit of ${String(max)}`
        : `The publish ran for ${String(value)} ms, over the limit of ${String(max)} ms`,
    );
    this.limit = limit;
    this.value = value;
    this.max = max;
  }
}
