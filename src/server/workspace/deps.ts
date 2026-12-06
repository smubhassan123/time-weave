import 'server-only';

import type { Repositories } from '@/server/repo';

/** The repository methods the service uses, so a test can supply a smaller in-memory set. */
type Methods<Name extends keyof Repositories, Method extends keyof Repositories[Name]> = Pick<
  Repositories[Name],
  Method
>;

type Versioned = 'get' | 'getCurrent' | 'getVersion';

/**
 * Deliberately has no releases, results, site state, or operations repository: an edit cannot
 * reach them (acceptance: the service never touches releases).
 */
export interface WorkspaceRepos {
  readonly assets: Methods<'assets', 'get'>;
  readonly entities: Methods<'entities', Versioned | 'getBySlug'>;
  readonly events: Methods<'events', Versioned | 'getBySlug' | 'listAssets'>;
  readonly participations: Methods<'participations', Versioned | 'listByEntity' | 'listByEvent'>;
  readonly timingRules: Methods<'timingRules', Versioned | 'listVersionsReferencingEvent'>;
  readonly sources: Methods<'sources', Versioned | 'listLinksForTarget'>;
  readonly places: Methods<'places', Versioned>;
  readonly passages: Methods<
    'passages',
    Versioned | 'getBySlug' | 'listLinks' | 'listLinksReferencingEvent' | 'getCollection'
  >;
  readonly readingPaths: Methods<
    'readingPaths',
    | Versioned
    | 'getBySlug'
    | 'listItems'
    | 'listItemsReferencingEvent'
    | 'listItemsWithPerspective'
    | 'listVersionsWithPerspective'
  >;
  readonly featuredComparisons: Methods<
    'featuredComparisons',
    Versioned | 'getBySlug' | 'listVersionsWithEntity'
  >;
  readonly roles: Methods<'roles', 'get'>;
  readonly workspaceEdits: Methods<'workspaceEdits', 'get' | 'findUndoOf' | 'apply'>;
}

export interface WorkspaceDeps {
  readonly repos: WorkspaceRepos;
  /** The current time as an ISO string, for `archived_at` and the edit's `created_at`. */
  readonly now: () => string;
}

/**
 * What deleting an entity for good reads and calls besides the edit service's repositories: the
 * kept releases, the duplicates that redirect to it, and the delete itself. It still has no way
 * to write a version or touch a release.
 */
export interface DeleteRepos extends WorkspaceRepos {
  readonly entities: Methods<
    'entities',
    Versioned | 'getBySlug' | 'listRedirectingTo' | 'deletePermanently'
  >;
  readonly events: Methods<'events', Versioned | 'getBySlug' | 'listAssets' | 'listRedirectingTo'>;
  readonly releases: Methods<'releases', 'listHolding'>;
}

export interface DeleteDeps {
  readonly repos: DeleteRepos;
  readonly now: () => string;
}
