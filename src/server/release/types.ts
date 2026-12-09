import 'server-only';

import type { Contradiction, ValidationProblem } from '@/shared/model';

import type { BuildStats } from './stats';

// The shapes of what blocks a release are model schemas, so the author API's responses share them.
export type {
  Contradiction,
  ItemRef,
  ItemType,
  ProblemCode,
  RuleReference,
  ValidationProblem,
} from '@/shared/model';

/** Something the author should know that does not stop the build. */
export type BuildWarning =
  | {
      readonly code: 'normalization_pending';
      readonly ruleId: string;
      readonly message: string;
    }
  | {
      /** The life's avatar key is not one of its kind's choices; readers see the default (M82). */
      readonly code: 'avatar_not_fitting';
      readonly entityId: string;
      readonly message: string;
    };

/**
 * What `buildRelease` returns. `blocked` means the author's data stops the release, so nothing
 * was written. A crash, a database failure, or a reached limit (`PublishLimitError`) is thrown,
 * not returned (plan 7.5: a processing failure is never reported as a historical contradiction).
 */
export type BuildOutcome =
  | {
      readonly status: 'built';
      readonly releaseId: string;
      readonly reusedResultIds: readonly string[];
      readonly newResultIds: readonly string[];
      readonly warnings: readonly BuildWarning[];
      readonly stats: BuildStats;
    }
  | {
      readonly status: 'blocked';
      readonly reason: 'validation';
      readonly problems: readonly ValidationProblem[];
    }
  | {
      readonly status: 'blocked';
      readonly reason: 'contradiction';
      readonly problems: readonly Contradiction[];
    };

/** A build that the author's data stopped: nothing was written. */
export type BlockedBuild = Extract<BuildOutcome, { status: 'blocked' }>;
