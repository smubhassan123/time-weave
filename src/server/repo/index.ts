import 'server-only';

import { createAssetRepo } from './assets';
import type { Db } from './db';
import { createEntityRepo } from './entities';
import { createEventRepo } from './events';
import { createFeaturedComparisonRepo } from './featured-comparisons';
import { createOperationRepo } from './operations';
import { createParticipationRepo } from './participations';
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

export { createAssetRepo } from './assets';
export type { Db } from './db';
export { createEntityRepo } from './entities';
export { RepoError } from './errors';
export type { RepoErrorKind } from './errors';
export { createEventRepo } from './events';
export { createFeaturedComparisonRepo } from './featured-comparisons';
export { createOperationRepo } from './operations';
export { createParticipationRepo } from './participations';
export { createPlaceRepo } from './places';
export { createReadingPathRepo } from './reading-paths';
export { createReleaseRepo } from './releases';
export { createResultRepo } from './results';
export { createRoleRepo } from './roles';
export { createSiteStateRepo } from './site-state';
export { createSourceRepo } from './sources';
export { createTimingRuleRepo } from './timing-rules';
export { createWorkingCopyRepo } from './working-copies';
export { createWorkspaceEditRepo } from './workspace-edits';

/** Every repository over one client. Callers that need only some can use the factories. */
export function createRepositories(db: Db) {
  return {
    assets: createAssetRepo(db),
    entities: createEntityRepo(db),
    events: createEventRepo(db),
    featuredComparisons: createFeaturedComparisonRepo(db),
    operations: createOperationRepo(db),
    participations: createParticipationRepo(db),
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
