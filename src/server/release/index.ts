import 'server-only';

/**
 * The release builder (M21, plan 7.5 steps 2 to 6): builds a candidate release from the ready
 * items of the workspace, checks every reference and rich text, solves every group of events
 * (reusing stored results whose timing inputs did not change), and writes the candidate with
 * its results. Nothing it writes is visible to readers until the publish step (M22) moves the
 * pointer. It never edits the workspace.
 *
 * `publish` (M22, plan 7.5 steps 1 to 8) is the one entry point for publishing: it records the
 * operation, builds, has the database move the pointer in one transaction, and purges caches.
 */
export { buildRelease } from './build';
export type { BuildRequest } from './build';
export { DEFAULT_PUBLISH_LIMITS, PublishLimitError, publishLimits } from './limits';
export type { BuildLimits, PublishLimits } from './limits';
export { publish } from './publish';
export type {
  PublishDeps,
  PublishFailureReason,
  PublishOutcome,
  PublishRequest,
  PublishWarning,
} from './publish';
export { CURRENT_RELEASE_CACHE_TAG, purgeCurrentReleaseCache } from './purge';
export type { ReleaseDeps, ReleaseRepos } from './deps';
export type { BuildStats } from './stats';
export type {
  BuildOutcome,
  BuildWarning,
  Contradiction,
  ItemRef,
  ItemType,
  ProblemCode,
  RuleReference,
  ValidationProblem,
} from './types';
