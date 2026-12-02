import 'server-only';

import type { Repositories } from '@/server/repo';
import type { AccountField, StoryField } from '@/shared/model';
import type { Json } from '@/shared/types';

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
  readonly entities: Methods<'entities', Versioned | 'getBySlug'>;
  readonly events: Methods<'events', Versioned | 'getBySlug' | 'listAssets'>;
  readonly participations: Methods<'participations', Versioned | 'listByEntity' | 'listByEvent'>;
  readonly timingRules: Methods<'timingRules', Versioned | 'listVersionsReferencingEvent'>;
  readonly sources: Methods<'sources', Versioned | 'listLinksForTarget'>;
  readonly places: Methods<'places', Versioned>;
  readonly readingPaths: Methods<
    'readingPaths',
    | Versioned
    | 'getBySlug'
    | 'listItems'
    | 'listItemsReferencingEvent'
    | 'listItemsWithPerspective'
    | 'listVersionsWithPerspective'
  >;
  readonly roles: Methods<'roles', 'get'>;
  readonly workspaceEdits: Methods<'workspaceEdits', 'get' | 'findUndoOf' | 'apply'>;
}

/**
 * The derived copies of rich text and names that a version stores (ADR 0002, plan 7.10). They
 * belong to the editor module (M26b), so the service takes them as a dependency and the route
 * that wires the service (M23) passes M26b's functions in.
 */
export interface RichTextDeriver {
  /** Plain text, normalized search text, and the ids the document refers to. */
  derive(field: StoryField | AccountField): {
    readonly text: string;
    readonly search: string;
    readonly refs: Json;
  };
  /** Lowercase, diacritics and the ʿ/ʾ letters removed: the form of `name_search` and `title_search`. */
  normalize(text: string): string;
}

export interface WorkspaceDeps {
  readonly repos: WorkspaceRepos;
  readonly richText: RichTextDeriver;
  /** The current time as an ISO string, for `archived_at` and the edit's `created_at`. */
  readonly now: () => string;
}
