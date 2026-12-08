import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow, TableUpdate } from './db';
import { done, listAll, maybeRow, row, rows } from './outcome';

export type ReadingPathRow = TableRow<'reading_paths'>;
export type ReadingPathVersionRow = TableRow<'reading_path_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const PATH_PLAN_COLUMNS = 'path_id,revision,title,summary,perspective_entity_id';
export type ReadingPathPlanVersion = SelectedRow<'reading_path_versions', typeof PATH_PLAN_COLUMNS>;
export type NewReadingPathVersion = TableInsert<'reading_path_versions'>;
export type ReadingPathItemRow = TableRow<'reading_path_items'>;

/** What the release plan reads of a path's step: the columns below, and no others. */
export const PATH_ITEM_PLAN_COLUMNS =
  'path_id,revision,item_id,position,event_id,endpoint,perspective_entity_id,narrative,narrative_schema_version,narrative_refs';
export type ReadingPathItemPlanRow = SelectedRow<
  'reading_path_items',
  typeof PATH_ITEM_PLAN_COLUMNS
>;
export type NewReadingPathItem = TableInsert<'reading_path_items'>;

export type ReadingPathPatch = Pick<
  TableUpdate<'reading_paths'>,
  'slug' | 'readiness' | 'archived_at'
>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Reading paths, their versions, and the items copied forward with each version. "Current" is
 * the highest revision (ADR 0002). Versions and items are append-only, so there is no update or
 * delete for them: reordering writes a new revision with all its items. A new path needs its
 * identity row and revision 1 in one transaction, which a single request cannot do; M20 does
 * that.
 */
export function createReadingPathRepo(db: Db) {
  return {
    async get(id: string): Promise<ReadingPathRow | null> {
      return maybeRow(
        await db.from('reading_paths').select().eq('id', id).maybeSingle(),
        at('reading_paths', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<ReadingPathRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(
          await db.from('reading_paths').select().in('id', chunk),
          at('reading_paths', 'getMany'),
        ),
      );
    },

    async getBySlug(slug: string): Promise<ReadingPathRow | null> {
      return maybeRow(
        await db.from('reading_paths').select().eq('slug', slug).maybeSingle(),
        at('reading_paths', 'getBySlug'),
      );
    },

    /** The identity rows with these slugs that exist, in no particular order. */
    async getManyBySlug(slugs: readonly string[]): Promise<ReadingPathRow[]> {
      return inChunks(slugs, async (chunk) =>
        rows(
          await db.from('reading_paths').select().in('slug', chunk),
          at('reading_paths', 'getManyBySlug'),
        ),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<ReadingPathRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('reading_paths').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('reading_paths', 'list'),
      );
    },

    async updateIdentity(id: string, patch: ReadingPathPatch): Promise<ReadingPathRow> {
      return row(
        await db.from('reading_paths').update(patch).eq('id', id).select().maybeSingle(),
        at('reading_paths', 'updateIdentity'),
      );
    },

    async getCurrent(id: string): Promise<ReadingPathVersionRow | null> {
      return maybeRow(
        await db
          .from('reading_path_versions')
          .select()
          .eq('path_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('reading_path_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<ReadingPathVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('reading_path_versions')
            .select()
            .in('path_id', [...ids])
            .order('path_id')
            .order('revision', { ascending: false }),
        at('reading_path_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.path_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`PATH_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<ReadingPathPlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.path_id,
        (chunk) =>
          db
            .from('reading_path_versions')
            .select(PATH_PLAN_COLUMNS)
            .in('path_id', chunk)
            .order('path_id')
            .order('revision', { ascending: false }),
        at('reading_path_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<ReadingPathVersionRow | null> {
      return maybeRow(
        await db
          .from('reading_path_versions')
          .select()
          .eq('path_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('reading_path_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<ReadingPathVersionRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_versions')
            .select()
            .eq('path_id', id)
            .order('revision', { ascending: false }),
        at('reading_path_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of a path. Write its items next, in the same revision. */
    async appendVersion(version: NewReadingPathVersion): Promise<ReadingPathVersionRow> {
      return row(
        await db.from('reading_path_versions').insert(version).select().single(),
        at('reading_path_versions', 'appendVersion'),
      );
    },

    /** The items of one revision, in reading order. */
    async listItems(pathId: string, revision: number): Promise<ReadingPathItemRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_items')
            .select()
            .eq('path_id', pathId)
            .eq('revision', revision)
            .order('position'),
        at('reading_path_items', 'listItems'),
      );
    },

    /** `listItems`, with only the columns the release plan reads (`PATH_ITEM_PLAN_COLUMNS`). */
    async listItemsForPlan(pathId: string, revision: number): Promise<ReadingPathItemPlanRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_items')
            .select(PATH_ITEM_PLAN_COLUMNS)
            .eq('path_id', pathId)
            .eq('revision', revision)
            .order('position'),
        at('reading_path_items', 'listItemsForPlan'),
      );
    },

    /** Every path item, in any revision, that points at an event (for archive checks). */
    async listItemsReferencingEvent(eventId: string): Promise<ReadingPathItemRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_items')
            .select()
            .eq('event_id', eventId)
            .order('path_id')
            .order('revision', { ascending: false })
            .order('position'),
        at('reading_path_items', 'listItemsReferencingEvent'),
      );
    },

    /**
     * Every path version, in any revision, whose perspective is `entityId`, and every path
     * item with that perspective (for archive checks). The caller keeps only the current
     * revisions of paths that are not archived.
     */
    async listVersionsWithPerspective(entityId: string): Promise<ReadingPathVersionRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_versions')
            .select()
            .eq('perspective_entity_id', entityId)
            .order('path_id')
            .order('revision', { ascending: false }),
        at('reading_path_versions', 'listVersionsWithPerspective'),
      );
    },

    async listItemsWithPerspective(entityId: string): Promise<ReadingPathItemRow[]> {
      return listAll(
        () =>
          db
            .from('reading_path_items')
            .select()
            .eq('perspective_entity_id', entityId)
            .order('path_id')
            .order('revision', { ascending: false })
            .order('position'),
        at('reading_path_items', 'listItemsWithPerspective'),
      );
    },

    /** Writes the items of a revision that was just written. Append-only. */
    async appendItems(items: readonly NewReadingPathItem[]): Promise<void> {
      if (items.length === 0) {
        return;
      }
      done(
        await db.from('reading_path_items').insert([...items]),
        at('reading_path_items', 'appendItems'),
      );
    },
  };
}

export type ReadingPathRepo = ReturnType<typeof createReadingPathRepo>;
