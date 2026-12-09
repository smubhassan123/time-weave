import 'server-only';

import type { Repositories } from '@/server/repo';

/** The repository methods the service uses, so a test can supply a smaller in-memory set. */
type Methods<Name extends keyof Repositories, Method extends keyof Repositories[Name]> = Pick<
  Repositories[Name],
  Method
>;

/** What every record with versions reads, one at a time and (for the edit's reads ahead) in bulk. */
type Versioned = 'get' | 'getMany' | 'getCurrent' | 'getCurrentMany' | 'getVersion';

/**
 * Deliberately has no results or operations repository, and reaches releases only to read: the
 * live release's pinned revisions, for discarding changes (M83). An edit never writes a release
 * (acceptance: the service never touches releases).
 */
export interface WorkspaceRepos {
  readonly assets: Methods<'assets', 'get'>;
  readonly entities: Methods<'entities', Versioned | 'getBySlug' | 'getManyBySlug'>;
  readonly events: Methods<
    'events',
    Versioned | 'getBySlug' | 'getManyBySlug' | 'listAssets' | 'listAssetsOf'
  >;
  readonly participations: Methods<
    'participations',
    Versioned | 'listByEntity' | 'listByEntities' | 'listByEvent'
  >;
  readonly timingRules: Methods<'timingRules', Versioned | 'listVersionsReferencingEvent'>;
  readonly sources: Methods<'sources', Versioned | 'listLinksForTarget'>;
  readonly places: Methods<'places', Versioned>;
  readonly passages: Methods<
    'passages',
    | Versioned
    | 'getBySlug'
    | 'getManyBySlug'
    | 'listLinks'
    | 'listLinksOf'
    | 'listLinksReferencingEvent'
    | 'listCollections'
  >;
  readonly readingPaths: Methods<
    'readingPaths',
    | Versioned
    | 'getBySlug'
    | 'getManyBySlug'
    | 'listItems'
    | 'listItemsReferencingEvent'
    | 'listItemsWithPerspective'
    | 'listVersionsWithPerspective'
  >;
  readonly featuredComparisons: Methods<
    'featuredComparisons',
    Versioned | 'getBySlug' | 'getManyBySlug' | 'listVersionsWithEntity'
  >;
  readonly roles: Methods<'roles', 'list'>;
  readonly siteState: Methods<'siteState', 'get'>;
  readonly releases: Methods<'releases', 'get' | 'listItems'>;
  readonly workspaceEdits: Methods<'workspaceEdits', 'get' | 'findUndoOf' | 'apply'>;
}

export interface WorkspaceDeps {
  readonly repos: WorkspaceRepos;
  /** The current time as an ISO string, for `archived_at` and the edit's `created_at`. */
  readonly now: () => string;
}

/**
 * What deleting an entity for good reads and calls: the entity, the kept releases that hold it,
 * and the delete itself. It has no way to write a version or touch a release.
 */
export interface DeleteDeps {
  readonly repos: {
    readonly entities: Methods<'entities', 'get' | 'deletePermanently'>;
    readonly releases: Methods<'releases', 'listHolding'>;
  };
}

/**
 * The service over these repositories, with the real clock. The audit timestamp of an edit's log
 * entry is the one place the service reads the time.
 */
export function workspaceDepsOf(repos: WorkspaceRepos): WorkspaceDeps {
  return { repos, now: () => new Date().toISOString() };
}
