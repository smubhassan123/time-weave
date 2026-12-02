import 'server-only';

import type { Derivation } from '@/shared/model';

import type { BuildStats } from './stats';

/** The kind of record a problem is about. Roles are not pinned in a release, so they are not here. */
export type ItemType =
  | 'entity'
  | 'event'
  | 'participation'
  | 'timing_rule'
  | 'source'
  | 'place'
  | 'reading_path'
  | 'featured_comparison';

export interface ItemRef {
  readonly type: ItemType;
  readonly id: string;
}

/**
 * Why a release is not built from the author's data:
 * - `draft`, `archived`, `missing`: the item refers to something the release does not hold,
 *   because it is a draft, archived, or does not exist.
 * - `lifespan_readiness`: an entity and its lifespan event are not both ready or both draft.
 * - `image_incomplete`: an image has no caption or no classification.
 * - `asset_unavailable`: an image's file is not a verified upload.
 * - `invalid_data`: a stored rule or text does not read as its schema says.
 * - `compile`: the timing compiler could not use a rule, participation, or entity.
 */
export type ProblemCode =
  | 'draft'
  | 'archived'
  | 'missing'
  | 'lifespan_readiness'
  | 'image_incomplete'
  | 'asset_unavailable'
  | 'invalid_data'
  | 'compile';

/** One thing that stops a build, with a message the author can act on. */
export interface ValidationProblem {
  readonly code: ProblemCode;
  /** The item with the problem. */
  readonly item: ItemRef;
  /** What it refers to, when the problem is a reference. An asset is not an item of the release. */
  readonly refers: { readonly type: ItemType | 'asset'; readonly id: string } | null;
  readonly message: string;
}

/** A rule of a conflict: an author rule with the revision the build used, or a built-in one. */
export interface RuleReference {
  readonly id: string;
  /** `null` for a built-in rule, which is generated and has no revisions. */
  readonly revision: number | null;
}

/** A group whose rules cannot all hold (plan 7.5 step 5). Nothing is written for it. */
export interface Contradiction {
  readonly groupId: string;
  readonly eventIds: readonly string[];
  readonly rules: readonly RuleReference[];
  /** An actual incompatible chain, as stored explanations are. Not necessarily the smallest. */
  readonly chain: Derivation;
  readonly message: string;
}

/** Something the author should know that does not stop the build. */
export interface BuildWarning {
  readonly code: 'normalization_pending';
  readonly ruleId: string;
  readonly message: string;
}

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
