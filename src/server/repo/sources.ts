import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';
import type { Citation } from '@/shared/model';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow } from './db';
import { done, listAll, maybeRow, row, rows } from './outcome';

export type SourceRow = TableRow<'sources'>;
export type SourceVersionRow = TableRow<'source_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const SOURCE_PLAN_COLUMNS = 'source_id,revision,kind,title,author,locator,asset_id,url,note';
export type SourcePlanVersion = SelectedRow<'source_versions', typeof SOURCE_PLAN_COLUMNS>;
export type NewSourceVersion = TableInsert<'source_versions'>;
export type SourceLinkRow = TableRow<'source_links'>;
export type NewSourceLink = TableInsert<'source_links'>;
export type SourceLinkTargetType = SourceLinkRow['target_type'];

/** The citations that the links of one record revision make: each source with its locator, if any. */
export function citationsOf(links: readonly SourceLinkRow[]): Citation[] {
  return links.map((link) =>
    link.locator === null
      ? { sourceId: link.source_id }
      : { sourceId: link.source_id, locator: link.locator },
  );
}

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Sources, their versions, and the links from other records to a source. Versions and links
 * are append-only: there is no update or delete for them. A link is copied forward for each
 * target revision, so a link row never changes.
 */
export function createSourceRepo(db: Db) {
  return {
    async get(id: string): Promise<SourceRow | null> {
      return maybeRow(
        await db.from('sources').select().eq('id', id).maybeSingle(),
        at('sources', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<SourceRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('sources').select().in('id', chunk), at('sources', 'getMany')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<SourceRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('sources').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('sources', 'list'),
      );
    },

    async setArchived(id: string, archivedAt: string | null): Promise<SourceRow> {
      return row(
        await db
          .from('sources')
          .update({ archived_at: archivedAt })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('sources', 'setArchived'),
      );
    },

    async getCurrent(id: string): Promise<SourceVersionRow | null> {
      return maybeRow(
        await db
          .from('source_versions')
          .select()
          .eq('source_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('source_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<SourceVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('source_versions')
            .select()
            .in('source_id', [...ids])
            .order('source_id')
            .order('revision', { ascending: false }),
        at('source_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.source_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`SOURCE_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<SourcePlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.source_id,
        (chunk) =>
          db
            .from('source_versions')
            .select(SOURCE_PLAN_COLUMNS)
            .in('source_id', chunk)
            .order('source_id')
            .order('revision', { ascending: false }),
        at('source_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<SourceVersionRow | null> {
      return maybeRow(
        await db
          .from('source_versions')
          .select()
          .eq('source_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('source_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<SourceVersionRow[]> {
      return listAll(
        () =>
          db
            .from('source_versions')
            .select()
            .eq('source_id', id)
            .order('revision', { ascending: false }),
        at('source_versions', 'listVersions'),
      );
    },

    async appendVersion(version: NewSourceVersion): Promise<SourceVersionRow> {
      return row(
        await db.from('source_versions').insert(version).select().single(),
        at('source_versions', 'appendVersion'),
      );
    },

    /** The sources linked to one revision of a record. */
    async listLinksForTarget(
      targetType: SourceLinkTargetType,
      targetId: string,
      targetRevision: number,
    ): Promise<SourceLinkRow[]> {
      return listAll(
        () =>
          db
            .from('source_links')
            .select()
            .eq('target_type', targetType)
            .eq('target_id', targetId)
            .eq('target_revision', targetRevision)
            .order('source_id'),
        at('source_links', 'listLinksForTarget'),
      );
    },

    /** Every record revision that cites a source. */
    async listLinksForSource(sourceId: string): Promise<SourceLinkRow[]> {
      return listAll(
        () =>
          db
            .from('source_links')
            .select()
            .eq('source_id', sourceId)
            .order('target_type')
            .order('target_id')
            .order('target_revision'),
        at('source_links', 'listLinksForSource'),
      );
    },

    /**
     * The links of every revision of every record of one type. The release builder keeps the
     * links of the revisions it pins, which is one read instead of one per record.
     */
    async listLinksForTargetType(targetType: SourceLinkTargetType): Promise<SourceLinkRow[]> {
      return listAll(
        () =>
          db
            .from('source_links')
            .select()
            .eq('target_type', targetType)
            .order('target_id')
            .order('target_revision')
            .order('source_id'),
        at('source_links', 'listLinksForTargetType'),
      );
    },

    /** Writes links for a target revision that was just written. Append-only. */
    async appendLinks(links: readonly NewSourceLink[]): Promise<void> {
      if (links.length === 0) {
        return;
      }
      done(await db.from('source_links').insert([...links]), at('source_links', 'appendLinks'));
    },
  };
}

export type SourceRepo = ReturnType<typeof createSourceRepo>;
