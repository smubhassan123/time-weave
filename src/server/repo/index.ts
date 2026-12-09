import 'server-only';

/**
 * Repositories: thin, typed queries over the Supabase tables.
 *
 * - Every repository takes its client as an argument (`createXRepo(db)`). None creates one;
 *   the session-bound and service-role factories live elsewhere (ADR 0004).
 * - "Current" is the highest revision of a version table (ADR 0002), which the database keeps
 *   in `current_revision` on the identity row. A current read asks the `tw_current_*_versions`
 *   function of the table for one row per item, never for every revision. Version rows are
 *   append-only, so there is no update or delete for them.
 * - Creating a new identity (entity, event, participation, place, source, passage, path,
 *   comparison, rule) needs its identity row and revision 1 in one transaction, because deferred checks
 *   run at commit. A single request cannot do that, so `workspaceEdits.apply` (M20) writes a
 *   whole edit through the `tw_apply_workspace_edit` function. The workspace edit service
 *   (`src/server/workspace`) is its only caller; the single-row writes here stay for tests and
 *   for the rows that need no second row (a new revision of an existing record).
 * - A component result is written with `results.write` (the result, its events and its
 *   explanations in one transaction, `tw_write_component_result`), then linked with
 *   `releases.linkComponents` (M21). Linking freezes a result's children.
 * - Storage objects (the release builder's graph artifacts) are written with `createArtifactRepo`,
 *   which needs the service-role client (ADR 0004), so it is not part of `createRepositories`.
 * - Lists read page after page of `PAGE_SIZE` rows, which must equal `max_rows` in
 *   `supabase/config.toml`; change both together.
 * - Failures are thrown as `RepoError` with a `kind` (see `errors.ts`); nothing is swallowed.
 */

import { createAssetRepo } from './assets';
import { createAuthorRepo } from './authors';
import type { Db } from './db';
import { createEntityRepo } from './entities';
import { createEventRepo } from './events';
import { createFeaturedComparisonRepo } from './featured-comparisons';
import { createOperationRepo } from './operations';
import { createParticipationRepo } from './participations';
import { createPassageRepo } from './passages';
import { createPinnedInputRepo } from './pinned-inputs';
import { createPlaceRepo } from './places';
import { createReadingPathRepo } from './reading-paths';
import { createReleaseRepo } from './releases';
import { createResultRepo } from './results';
import { createRoleRepo } from './roles';
import { createSiteStateRepo } from './site-state';
import { createSourceRepo } from './sources';
import { createTimingRuleRepo } from './timing-rules';
import { createWorkingCopyRepo } from './working-copies';
import { createWorkspaceEditRepo } from './workspace-edits';

export { createArtifactRepo, createServiceRoleArtifactRepo } from './artifacts';
export type { ArtifactRepo } from './artifacts';
export { createAssetRepo } from './assets';
export type { AssetRepo, AssetRow, ReleasedAsset } from './assets';
export { createAttachmentRepo, createServiceRoleAttachmentRepo } from './attachments';
export type { AttachmentRepo } from './attachments';
export { createAuthorRepo } from './authors';
export type { Db, TableInsert, TableName, TableRow } from './db';
export { createEntityRepo } from './entities';
export { RepoError } from './errors';
export type { RepoErrorKind } from './errors';
export { createEventRepo } from './events';
export { createFeaturedComparisonRepo } from './featured-comparisons';
export { pinKey, readLivePins } from './live-pins';
export type { LivePinRepos, LivePins } from './live-pins';
export { createOperationRepo } from './operations';
export type { JsonObject } from './operations';
export { createParticipationRepo } from './participations';
export { createPassageRepo } from './passages';
export type { PassageRepo } from './passages';
export { createPinnedInputRepo } from './pinned-inputs';
export type { PinnedInputRepo } from './pinned-inputs';
export { createPlaceRepo } from './places';
export { createReadingPathRepo } from './reading-paths';
export { createReleaseRepo } from './releases';
export type { ReleaseRepo } from './releases';
export { createResultRepo } from './results';
export type {
  ComponentResultRow,
  NewComponentResult,
  ResolvedEvent,
  ResultExplanation,
  ResultRepo,
} from './results';
export { createRoleRepo } from './roles';
export type { RoleRepo } from './roles';
export { createSiteStateRepo } from './site-state';
export { citationsOf, createSourceRepo } from './sources';
export type { SourceLinkRow } from './sources';
export { createTimingRuleRepo } from './timing-rules';
export { createWorkingCopyRepo } from './working-copies';
export { createWorkspaceEditRepo } from './workspace-edits';
export type {
  DeleteWorkingCopiesStep,
  InsertStep,
  PlanInsertTable,
  PlanStep,
  UpdateStep,
  WorkspaceEditPlan,
} from './workspace-edits';

/** Every repository over one client. Callers that need only some can use the factories. */
export function createRepositories(db: Db) {
  return {
    assets: createAssetRepo(db),
    authors: createAuthorRepo(db),
    entities: createEntityRepo(db),
    events: createEventRepo(db),
    featuredComparisons: createFeaturedComparisonRepo(db),
    operations: createOperationRepo(db),
    participations: createParticipationRepo(db),
    passages: createPassageRepo(db),
    pinnedInputs: createPinnedInputRepo(db),
    places: createPlaceRepo(db),
    readingPaths: createReadingPathRepo(db),
    releases: createReleaseRepo(db),
    results: createResultRepo(db),
    roles: createRoleRepo(db),
    siteState: createSiteStateRepo(db),
    sources: createSourceRepo(db),
    timingRules: createTimingRuleRepo(db),
    workingCopies: createWorkingCopyRepo(db),
    workspaceEdits: createWorkspaceEditRepo(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
