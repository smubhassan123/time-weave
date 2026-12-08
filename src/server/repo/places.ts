import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow } from './db';
import { maybeRow, row, listAll, rows } from './outcome';

export type PlaceRow = TableRow<'places'>;
export type PlaceVersionRow = TableRow<'place_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const PLACE_PLAN_COLUMNS =
  'place_id,revision,name,original_script_name,approx_lat,approx_lon';
export type PlacePlanVersion = SelectedRow<'place_versions', typeof PLACE_PLAN_COLUMNS>;
export type NewPlaceVersion = TableInsert<'place_versions'>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Places and their versions. "Current" is the highest revision (ADR 0002). Version rows are
 * append-only, so there is no update or delete for them. A new place needs its identity row
 * and its revision 1 in one transaction, which a single request cannot do; M20 does that.
 */
export function createPlaceRepo(db: Db) {
  return {
    async get(id: string): Promise<PlaceRow | null> {
      return maybeRow(
        await db.from('places').select().eq('id', id).maybeSingle(),
        at('places', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<PlaceRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('places').select().in('id', chunk), at('places', 'getMany')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<PlaceRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('places').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('places', 'list'),
      );
    },

    async setArchived(id: string, archivedAt: string | null): Promise<PlaceRow> {
      return row(
        await db
          .from('places')
          .update({ archived_at: archivedAt })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('places', 'setArchived'),
      );
    },

    async getCurrent(id: string): Promise<PlaceVersionRow | null> {
      return maybeRow(
        await db
          .from('place_versions')
          .select()
          .eq('place_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('place_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<PlaceVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('place_versions')
            .select()
            .in('place_id', [...ids])
            .order('place_id')
            .order('revision', { ascending: false }),
        at('place_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.place_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`PLACE_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<PlacePlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.place_id,
        (chunk) =>
          db
            .from('place_versions')
            .select(PLACE_PLAN_COLUMNS)
            .in('place_id', chunk)
            .order('place_id')
            .order('revision', { ascending: false }),
        at('place_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<PlaceVersionRow | null> {
      return maybeRow(
        await db
          .from('place_versions')
          .select()
          .eq('place_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('place_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<PlaceVersionRow[]> {
      return listAll(
        () =>
          db
            .from('place_versions')
            .select()
            .eq('place_id', id)
            .order('revision', { ascending: false }),
        at('place_versions', 'listVersions'),
      );
    },

    /** Writes the next revision of an existing place. A revision written twice is a `conflict`. */
    async appendVersion(version: NewPlaceVersion): Promise<PlaceVersionRow> {
      return row(
        await db.from('place_versions').insert(version).select().single(),
        at('place_versions', 'appendVersion'),
      );
    },
  };
}

export type PlaceRepo = ReturnType<typeof createPlaceRepo>;
