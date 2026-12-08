import 'server-only';

import { FILTERS_PER_REQUEST, inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';
import { passageReferenceSchema } from '@/shared/model';
import type { PassageReference } from '@/shared/model';

import { listCurrent } from './current-versions';
import type { Db, SelectedRow, TableInsert, TableRow } from './db';
import { done, listAll, maybeRow, row, rows } from './outcome';

export type PassageRow = TableRow<'passages'>;
export type PassageVersionRow = TableRow<'passage_versions'>;

/** What the release plan reads of a current version: the columns below, and no others. */
export const PASSAGE_PLAN_COLUMNS =
  'passage_id,revision,kind,surah,first_ayah,last_ayah,collection_key,hadith_number,arabic,transliteration,translation,source_id,era_key,note,note_schema_version,note_refs';
export type PassagePlanVersion = SelectedRow<'passage_versions', typeof PASSAGE_PLAN_COLUMNS>;
export type NewPassageVersion = TableInsert<'passage_versions'>;
export type PassageLinkRow = TableRow<'passage_links'>;
export type NewPassageLink = TableInsert<'passage_links'>;
export type HadithCollectionRow = TableRow<'hadith_collections'>;

const at = (table: string, operation: string) => ({ table, operation });

/** The columns of a passage version that hold its reference. */
export type ReferenceColumns = Pick<
  PassageVersionRow,
  'kind' | 'surah' | 'first_ayah' | 'last_ayah' | 'collection_key' | 'hadith_number'
>;

/**
 * The reference a passage version's columns state, or the reasons they do not state one the
 * model accepts (a row the database's own checks should have refused, but a hand-written one
 * could break).
 */
export function passageReferenceOf(columns: ReferenceColumns): PassageReference | string {
  const parsed = passageReferenceSchema.safeParse(
    columns.kind === 'quran'
      ? {
          kind: columns.kind,
          surah: columns.surah,
          firstAyah: columns.first_ayah,
          lastAyah: columns.last_ayah,
        }
      : {
          kind: columns.kind,
          collectionKey: columns.collection_key,
          number: columns.hadith_number,
        },
  );
  return parsed.success
    ? parsed.data
    : parsed.error.issues
        .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
        .join('; ');
}

/**
 * Passages (Quran verses and hadith), their versions, and the event links of each revision.
 * "Current" is the highest revision (ADR 0002). Versions and links are append-only: there is no
 * update or delete for them, and a link is copied forward for each revision. A new passage
 * needs its identity row and revision 1 in one transaction, which a single request cannot do;
 * the workspace edit service does that (`workspaceEdits.apply`). The hadith collections are
 * here too, because a hadith's reference names one.
 */
export function createPassageRepo(db: Db) {
  return {
    async get(id: string): Promise<PassageRow | null> {
      return maybeRow(
        await db.from('passages').select().eq('id', id).maybeSingle(),
        at('passages', 'get'),
      );
    },

    /** The identity rows with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<PassageRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('passages').select().in('id', chunk), at('passages', 'getMany')),
      );
    },

    async getBySlug(slug: string): Promise<PassageRow | null> {
      return maybeRow(
        await db.from('passages').select().eq('slug', slug).maybeSingle(),
        at('passages', 'getBySlug'),
      );
    },

    /** The identity rows with these slugs that exist, in no particular order. */
    async getManyBySlug(slugs: readonly string[]): Promise<PassageRow[]> {
      return inChunks(slugs, async (chunk) =>
        rows(await db.from('passages').select().in('slug', chunk), at('passages', 'getManyBySlug')),
      );
    },

    async list(options: { includeArchived?: boolean } = {}): Promise<PassageRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(
        () => {
          const query = db.from('passages').select();
          return (withArchived ? query : query.is('archived_at', null))
            .order('created_at')
            .order('id');
        },
        at('passages', 'list'),
      );
    },

    async setArchived(id: string, archivedAt: string | null): Promise<PassageRow> {
      return row(
        await db
          .from('passages')
          .update({ archived_at: archivedAt })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('passages', 'setArchived'),
      );
    },

    async getCurrent(id: string): Promise<PassageVersionRow | null> {
      return maybeRow(
        await db
          .from('passage_versions')
          .select()
          .eq('passage_id', id)
          .order('revision', { ascending: false })
          .limit(1)
          .maybeSingle(),
        at('passage_versions', 'getCurrent'),
      );
    },

    async getCurrentMany(ids: readonly string[]): Promise<PassageVersionRow[]> {
      if (ids.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('passage_versions')
            .select()
            .in('passage_id', [...ids])
            .order('passage_id')
            .order('revision', { ascending: false }),
        at('passage_versions', 'getCurrentMany'),
      );
      return latestBy(found, (version) => version.passage_id);
    },

    /**
     * `getCurrentMany`, with only the columns the release plan reads (`PASSAGE_PLAN_COLUMNS`): the
     * workspace check, a publish and the preview read every current version, so the long
     * derived texts they never use are left out.
     */
    async getCurrentManyForPlan(ids: readonly string[]): Promise<PassagePlanVersion[]> {
      return listCurrent(
        ids,
        (version) => version.passage_id,
        (chunk) =>
          db
            .from('passage_versions')
            .select(PASSAGE_PLAN_COLUMNS)
            .in('passage_id', chunk)
            .order('passage_id')
            .order('revision', { ascending: false }),
        at('passage_versions', 'getCurrentManyForPlan'),
      );
    },

    async getVersion(id: string, revision: number): Promise<PassageVersionRow | null> {
      return maybeRow(
        await db
          .from('passage_versions')
          .select()
          .eq('passage_id', id)
          .eq('revision', revision)
          .maybeSingle(),
        at('passage_versions', 'getVersion'),
      );
    },

    /** Every revision, newest first. */
    async listVersions(id: string): Promise<PassageVersionRow[]> {
      return listAll(
        () =>
          db
            .from('passage_versions')
            .select()
            .eq('passage_id', id)
            .order('revision', { ascending: false }),
        at('passage_versions', 'listVersions'),
      );
    },

    async appendVersion(version: NewPassageVersion): Promise<PassageVersionRow> {
      return row(
        await db.from('passage_versions').insert(version).select().single(),
        at('passage_versions', 'appendVersion'),
      );
    },

    /** The links of one revision of a passage. */
    async listLinks(passageId: string, revision: number): Promise<PassageLinkRow[]> {
      return listAll(
        () =>
          db
            .from('passage_links')
            .select()
            .eq('passage_id', passageId)
            .eq('passage_revision', revision)
            .order('event_id')
            .order('relation'),
        at('passage_links', 'listLinks'),
      );
    },

    /** The links of each of these passage revisions (`listLinks` for many), in no set order. */
    async listLinksOf(
      revisions: readonly { readonly passageId: string; readonly revision: number }[],
    ): Promise<PassageLinkRow[]> {
      return inChunks(
        revisions,
        (chunk) =>
          listAll(
            () =>
              db
                .from('passage_links')
                .select()
                .or(
                  chunk
                    .map(
                      (link) =>
                        `and(passage_id.eq.${link.passageId},passage_revision.eq.${String(link.revision)})`,
                    )
                    .join(','),
                )
                .order('passage_id')
                .order('passage_revision')
                .order('event_id')
                .order('relation'),
            at('passage_links', 'listLinksOf'),
          ),
        FILTERS_PER_REQUEST,
      );
    },

    /**
     * The links of every revision of every passage. The release builder keeps the links of the
     * revisions it pins, which is one read instead of one per passage.
     */
    async listAllLinks(): Promise<PassageLinkRow[]> {
      return listAll(
        () =>
          db
            .from('passage_links')
            .select()
            .order('passage_id')
            .order('passage_revision')
            .order('event_id')
            .order('relation'),
        at('passage_links', 'listAllLinks'),
      );
    },

    /** Every revision of every passage that links an event. */
    async listLinksReferencingEvent(eventId: string): Promise<PassageLinkRow[]> {
      return listAll(
        () =>
          db
            .from('passage_links')
            .select()
            .eq('event_id', eventId)
            .order('passage_id')
            .order('passage_revision')
            .order('relation'),
        at('passage_links', 'listLinksReferencingEvent'),
      );
    },

    /** Writes links for a revision that was just written. Append-only. */
    async appendLinks(links: readonly NewPassageLink[]): Promise<void> {
      if (links.length === 0) {
        return;
      }
      done(await db.from('passage_links').insert([...links]), at('passage_links', 'appendLinks'));
    },

    /** Every hadith collection, by key. */
    async listCollections(): Promise<HadithCollectionRow[]> {
      return listAll(
        () => db.from('hadith_collections').select().order('key'),
        at('hadith_collections', 'listCollections'),
      );
    },

    /** Adds a collection. Its key is never changed or reused: a taken key is a `conflict`. */
    async addCollection(
      collection: TableInsert<'hadith_collections'>,
    ): Promise<HadithCollectionRow> {
      return row(
        await db.from('hadith_collections').insert(collection).select().single(),
        at('hadith_collections', 'addCollection'),
      );
    },

    async getCollection(key: string): Promise<HadithCollectionRow | null> {
      return maybeRow(
        await db.from('hadith_collections').select().eq('key', key).maybeSingle(),
        at('hadith_collections', 'getCollection'),
      );
    },
  };
}

export type PassageRepo = ReturnType<typeof createPassageRepo>;
