import 'server-only';

import { formatNumrange, isEmptyNumrange, parseNonEmptyNumrange } from '@/server/codec/numrange';
import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';
import type { NumrangeBounds } from '@/shared/model';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow, TableUpdate } from './db';
import type { RepoErrorContext } from './errors';
import { decode, maybeRow, row, listAll, rows } from './outcome';

export type FeaturedComparisonRow = TableRow<'featured_comparisons'>;
export type FeaturedComparisonPatch = Pick<
  TableUpdate<'featured_comparisons'>,
  'slug' | 'readiness' | 'archived_at'
>;

/** A version with `view_window` decoded: `null` lets the app choose the window. */
export type FeaturedComparisonVersion = Omit<
  TableRow<'featured_comparison_versions'>,
  'view_window'
> & {
  readonly view_window: NumrangeBounds | null;
};

/** What the release plan reads of a current version: the columns below, and no others. */
export const COMPARISON_PLAN_COLUMNS =
  'featured_comparison_id,revision,title,entity_ids,mode,display_calendars,view_window';

type ComparisonPlanRow = SelectedRow<
  'featured_comparison_versions',
  typeof COMPARISON_PLAN_COLUMNS
>;

/** A plan version with `view_window` decoded, as `FeaturedComparisonVersion` has it. */
export type FeaturedComparisonPlanVersion = Omit<ComparisonPlanRow, 'view_window'> & {
  readonly view_window: NumrangeBounds | null;
};

export type NewFeaturedComparisonVersion = Omit<
  TableInsert<'featured_comparison_versions'>,
  'view_window'
> & {
  readonly view_window?: NumrangeBounds | null;
};

const at = (table: string, operation: string) => ({ table, operation });

/** The `view_window` column as PostgreSQL prints it: `null` when the author set none. */
export function decodeViewWindow(
  raw: unknown,
  context: RepoErrorContext,
  what: string,
): NumrangeBounds | null {
  return decode(
    () => {
      if (raw === null || raw === undefined) {
        return null;
      }
      if (typeof raw !== 'string') {
        throw new TypeError('view_window is not text');
      }
      return parseNonEmptyNumrange(raw);
    },
    context,
    what,
  );
}

/** A version row (whole, or the columns of one read) with `view_window` decoded. */
function decodeVersion<
  Raw extends Pick<
    TableRow<'featured_comparison_versions'>,
    'featured_comparison_id' | 'revision' | 'view_window'
  >,
>(
  raw: Raw,
  operation: string,
): Omit<Raw, 'view_window'> & { readonly view_window: NumrangeBounds | null } {
  return {
    ...raw,
    view_window: decodeViewWindow(
      raw.view_window,
      at('featured_comparison_versions', operation),
      `view_window of ${raw.featured_comparison_id} revision ${String(raw.revision)}`,
    ),
  };
}

function encodeVersion(
  version: NewFeaturedComparisonVersion,
  operation: string,
): TableInsert<'featured_comparison_versions'> {
  const { view_window: window, ...rest } = version;
  if (window === undefined) {
    return rest;
  }
  return {
    ...rest,
    view_window: decode(
      () => {
        if (window === null) {
          return null;
        }
        if (isEmptyNumrange(window)) {
          throw new Error('a view window cannot be empty');
        }
        return formatNumrange(window);
      },
      at('featured_comparison_versions', operation),
      'view_window to write',
    ),
  };
}

/**
 * Featured comparisons and their versions. "Current" is the highest revision (ADR 0002). Version
 * rows are append-only. `view_window` is a `numrange`, so it passes through the range codec.
 * A new comparison needs its identity row and revision 1 in one transaction, which a single
 * request cannot do; M20 does that.
 */
export function createFeaturedComparisonRepo(db: Db) {
  return {
    async get(id: string): Promise<FeaturedComparisonRow | null> {
      return maybeRow(
        await db.from('featured_comparisons').select().eq('id', id).maybeSingle(),
        at('featured_comparisons', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<FeaturedComparisonRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(
          await db.from('featured_comparisons').select().in('id', chunk),
          at('featured_comparisons', 'getMany'),
        ),
      );
    },

    async getBySlug(slug: string): Promise<FeaturedComparisonRow | null> {
      return maybeRow(
        await db.from('featured_comparisons').select().eq('slug', slug).maybeSingle(),
        at('featured_comparisons', 'getBySlug'),
      );
    },

    /** The identity rows with these slugs that exist, in no particular order. */
    async getManyBySlug(slugs: readonly string[]): Promise<FeaturedComparisonRow[]> {
      return inChunks(slugs, async (chunk) =>
        rows(
          await db.from('featured_comparisons').select().in('slug', chunk),
          at('featured_comparisons', 'getManyBySlug'),
        ),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<FeaturedComparisonRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('featured_comparisons').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('featured_comparisons', 'list'),
      );
    },

    async updateIdentity(
      id: string,
      patch: FeaturedComparisonPatch,
    ): Promise<FeaturedComparisonRow> {
      return row(
        await db.from('featured_comparisons').update(patch).eq('id', id).select().maybeSingle(),
        at('featured_comparisons', 'updateIdentity'),
      );
    },

    async getCurrent(id: string): Promise<FeaturedComparisonVersion | null> {
      const found = maybeRow(
        await db
          .from('featured_comparison_versions')
          .select()
          .eq('featured_comparison_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('featured_comparison_versions', 'getCurrent'),
      );
      return found === null ? null : decodeVersion(found, 'getCurrent');
    },

    async getCurrentMany(ids: readonly string[]): Promise<FeaturedComparisonVersion[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('featured_comparison_versions')
            .select()
            .in('featured_comparison_id', [...ids])
            .order('featured_comparison_id')
            .order('revision', { ascending: false }),
        at('featured_comparison_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.featured_comparison_id).map((version) =>
        decodeVersion(version, 'getCurrentMany'),
      );
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`COMPARISON_PLAN_COLUMNS`).
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<FeaturedComparisonPlanVersion[]> {
      const found = await listCurrent<ComparisonPlanRow>(
        ids,
        (version) => version.featured_comparison_id,
        (chunk) =>
          db
            .from('featured_comparison_versions')
            .select(COMPARISON_PLAN_COLUMNS)
            .in('featured_comparison_id', chunk)
            .order('featured_comparison_id')
            .order('revision', { ascending: false }),
        at('featured_comparison_versions', 'getCurrentManyForPlan'),
      );
      return found.map((version) => decodeVersion(version, 'getCurrentManyForPlan'));
    },

    async getVersion(id: string, revision: number): Promise<FeaturedComparisonVersion | null> {
      const found = maybeRow(
        await db
          .from('featured_comparison_versions')
          .select()
          .eq('featured_comparison_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('featured_comparison_versions', 'getVersion'),
      );
      return found === null ? null : decodeVersion(found, 'getVersion');
    },

    /**
     * The versions, of any revision, that list an entity as one of their lives. The caller keeps
     * the ones that are a comparison's current revision, and of comparisons that are not archived.
     */
    async listVersionsWithEntity(entityId: string): Promise<FeaturedComparisonVersion[]> {
      const found = await listAll(
        () =>
          db
            .from('featured_comparison_versions')
            .select()
            .contains('entity_ids', [entityId])
            .order('featured_comparison_id')
            .order('revision', { ascending: false }),
        at('featured_comparison_versions', 'listVersionsWithEntity'),
      );
      return found.map((version) => decodeVersion(version, 'listVersionsWithEntity'));
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<FeaturedComparisonVersion[]> {
      const found = await listAll(
        () =>
          db
            .from('featured_comparison_versions')
            .select()
            .eq('featured_comparison_id', id)
            .order('revision', { ascending: false }),
        at('featured_comparison_versions', 'listVersions'),
      );
      return found.map((version) => decodeVersion(version, 'listVersions'));
    },

    async appendVersion(version: NewFeaturedComparisonVersion): Promise<FeaturedComparisonVersion> {
      const encoded = encodeVersion(version, 'appendVersion');
      const written = row(
        await db.from('featured_comparison_versions').insert(encoded).select().single(),
        at('featured_comparison_versions', 'appendVersion'),
      );
      return decodeVersion(written, 'appendVersion');
    },
  };
}

export type FeaturedComparisonRepo = ReturnType<typeof createFeaturedComparisonRepo>;
