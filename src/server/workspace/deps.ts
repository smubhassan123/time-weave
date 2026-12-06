import 'server-only';

import type { Repositories } from '@/server/repo';

/** The repository methods the service uses, so a test can supply a smaller in-memory set. */
type Methods<Name extends keyof Repositories, Method extends keyof Repositories[Name]> = Pick<
  Repositories[Name],
  Method
>;

type Versioned = 'get' | 'getCurrent' | 'getVersion';
/** The records that are ready or draft also read many identity rows at once (`preloadIdentities`). */
type Readable = Versioned | 'getMany';

/**
 * Deliberately has no releases, results, site state, or operations repository: an edit cannot
 * reach them (acceptance: the service never touches releases).
 */
export interface WorkspaceRepos {
  readonly assets: Methods<'assets', 'get'>;
  readonly entities: Methods<'entities', Readable | 'getBySlug'>;
  readonly events: Methods<'events', Readable | 'getBySlug' | 'listAssets'>;
  readonly participations: Methods<'participations', Versioned | 'listByEntity' | 'listByEvent'>;
  readonly timingRules: Methods<'timingRules', Versioned | 'listVersionsReferencingEvent'>;
  readonly sources: Methods<'sources', Versioned | 'listLinksForTarget'>;
  readonly places: Methods<'places', Versioned>;
  readonly passages: Methods<
    'passages',
    Readable | 'getBySlug' | 'listLinks' | 'listLinksReferencingEvent' | 'getCollection'
  >;
  readonly readingPaths: Methods<
    'readingPaths',
    | Readable
    | 'getBySlug'
    | 'listItems'
    | 'listItemsReferencingEvent'
    | 'listItemsWithPerspective'
    | 'listVersionsWithPerspective'
  >;
  readonly featuredComparisons: Methods<
    'featuredComparisons',
    Readable | 'getBySlug' | 'listVersionsWithEntity'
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
 * What deleting an entity for good reads and calls: the entity, the kept releases that hold it,
 * and the delete itself. It has no way to write a version or touch a release.
 */
export interface DeleteDeps {
  readonly repos: {
    readonly entities: Methods<'entities', 'get' | 'deletePermanently'>;
    readonly releases: Methods<'releases', 'listHolding'>;
  };
}
