import 'server-only';

/**
 * The release builder (M21, plan 7.5 steps 2 to 6): builds a candidate release from the ready
 * items of the workspace, checks every reference and rich text, solves every group of events
 * (reusing stored results whose timing inputs did not change), and writes the candidate with
 * its results. Nothing it writes is visible to readers until the publish step (M22) moves the
 * pointer. It never edits the workspace.
 */
export { buildRelease } from './build';
export type { BuildRequest } from './build';
export type { ReleaseDeps, ReleaseRepos } from './deps';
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
