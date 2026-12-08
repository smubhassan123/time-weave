import 'server-only';

import type { ArtifactRepo, Repositories } from '@/server/repo';

/**
 * The repository methods the builder uses (the plan reads versions with `getCurrentManyForPlan`,
 * which selects only the columns it uses), so a test can supply a smaller in-memory set. */
type Methods<Name extends keyof Repositories, Method extends keyof Repositories[Name]> = Pick<
  Repositories[Name],
  Method
>;

type Readable = 'list' | 'getCurrentManyForPlan';

/**
 * Deliberately has no site state, operations, or workspace-edit repository: building a release
 * never moves the live pointer (M22), records an operation (M22), or edits the workspace.
 */
export interface ReleaseRepos {
  readonly entities: Methods<'entities', Readable>;
  readonly events: Methods<'events', Readable | 'listAllAssets'>;
  readonly participations: Methods<'participations', Readable>;
  readonly timingRules: Methods<'timingRules', Readable>;
  readonly sources: Methods<'sources', Readable | 'listLinksForTargetType'>;
  readonly places: Methods<'places', Readable>;
  readonly readingPaths: Methods<'readingPaths', Readable | 'listItemsForPlan'>;
  readonly featuredComparisons: Methods<'featuredComparisons', Readable>;
  readonly passages: Methods<'passages', Readable | 'listAllLinks' | 'listCollections'>;
  readonly assets: Methods<'assets', 'get'>;
  readonly roles: Methods<'roles', 'list'>;
  readonly results: Methods<'results', 'findByHashes' | 'write'>;
  readonly releases: Methods<
    'releases',
    'insertCandidate' | 'addItems' | 'addSearchDocuments' | 'linkComponents'
  >;
}

export interface ReleaseDeps {
  /** Session-bound repositories: the author builds a release, so it is written as the author. */
  readonly repos: ReleaseRepos;
  /**
   * Writes the compiled graphs to Storage. It is a separate dependency because Storage is
   * reached only with the service-role client (ADR 0004), never with the author's session.
   */
  readonly artifacts: Pick<ArtifactRepo, 'putJson'>;
}
