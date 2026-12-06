import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';

import type { Db, TableInsert, TableRow } from './db';
import { done, listAll, maybeRow, row, rows } from './outcome';

export type ReleaseRow = TableRow<'releases'>;
export type ReleaseItemRow = TableRow<'release_items'>;
export type ReleaseItemType = ReleaseItemRow['item_type'];
export type ReleaseComponentRow = TableRow<'release_components'>;
export type ReleaseSearchDocumentRow = TableRow<'release_search_documents'>;
export type NewReleaseSearchDocument = TableInsert<'release_search_documents'>;

/**
 * A release is always inserted as a candidate: `number` and `published_at` are not part of
 * this type, and the database refuses a release that arrives with either set. Only the publish
 * function (M22) turns a candidate into a published release.
 */
export type NewCandidateRelease = Pick<
  TableInsert<'releases'>,
  | 'input_hash'
  | 'conventions_version'
  | 'normalizer_version'
  | 'compiler_version'
  | 'solver_version'
  | 'parent_release_id'
  | 'notes'
>;

export type NewReleaseItem = Pick<
  TableInsert<'release_items'>,
  'item_type' | 'item_id' | 'revision'
>;

const at = (table: string, operation: string) => ({ table, operation });

/**
 * Releases and what belongs to them. A release, its items, its component links and its search
 * documents are written while it is a candidate. Once it is published, the database refuses
 * every write to them, so these methods start failing with `immutable` by design. There is no
 * update or delete method for a release: publishing is M22's job and pruning is M48's.
 *
 * A component result must be complete (its resolved events and explanations written) before
 * `linkComponents` links it, because linking freezes it.
 */
export function createReleaseRepo(db: Db) {
  return {
    async get(id: string): Promise<ReleaseRow | null> {
      return maybeRow(
        await db.from('releases').select().eq('id', id).maybeSingle(),
        at('releases', 'get'),
      );
    },

    /** The release with this number. Numbers belong to published releases only. */
    async getByNumber(number: number): Promise<ReleaseRow | null> {
      return maybeRow(
        await db.from('releases').select().eq('number', number).maybeSingle(),
        at('releases', 'getByNumber'),
      );
    },

    /** Newest first. `published` limits the list to published releases or to candidates. */
    async list(options: { published?: boolean } = {}): Promise<ReleaseRow[]> {
      const { published } = options;
      return listAll(
        () => {
          const query = db.from('releases').select();
          const filtered =
            published === undefined
              ? query
              : published
                ? query.not('published_at', 'is', null)
                : query.is('published_at', null);
          return filtered
            .order('created_at', { ascending: false })
            .order('id', { ascending: false });
        },
        at('releases', 'list'),
      );
    },

    async insertCandidate(candidate: NewCandidateRelease): Promise<ReleaseRow> {
      return row(
        await db
          .from('releases')
          .insert({
            input_hash: candidate.input_hash,
            conventions_version: candidate.conventions_version,
            normalizer_version: candidate.normalizer_version,
            compiler_version: candidate.compiler_version,
            solver_version: candidate.solver_version,
            parent_release_id: candidate.parent_release_id ?? null,
            notes: candidate.notes ?? null,
          })
          .select()
          .single(),
        at('releases', 'insertCandidate'),
      );
    },

    /** Every item in the release, or only one type, in a stable order. */
    async listItems(
      releaseId: string,
      options: { itemType?: ReleaseItemType } = {},
    ): Promise<ReleaseItemRow[]> {
      const { itemType } = options;
      return listAll(
        () => {
          const query = db.from('release_items').select().eq('release_id', releaseId);
          return (itemType === undefined ? query : query.eq('item_type', itemType))
            .order('item_type')
            .order('item_id');
        },
        at('release_items', 'listItems'),
      );
    },

    /**
     * The releases (published or not) that hold any of these items, in no set order: what must be
     * pruned before an item can be deleted for good.
     */
    async listHolding(
      items: readonly { readonly type: ReleaseItemType; readonly id: string }[],
    ): Promise<ReleaseRow[]> {
      const releaseIds = new Set<string>();
      for (const type of new Set(items.map((item) => item.type))) {
        const ids = items.filter((item) => item.type === type).map((item) => item.id);
        const held = await inChunks(ids, (chunk) =>
          listAll(
            () =>
              db
                .from('release_items')
                .select('release_id')
                .eq('item_type', type)
                .in('item_id', chunk)
                .order('release_id')
                .order('item_id'),
            at('release_items', 'listHolding'),
          ),
        );
        for (const { release_id } of held) {
          releaseIds.add(release_id);
        }
      }
      return inChunks([...releaseIds], async (chunk) =>
        rows(
          await db.from('releases').select().in('id', chunk).limit(chunk.length),
          at('releases', 'listHolding'),
        ),
      );
    },

    /** Adds the pinned revisions of a candidate's manifest. */
    async addItems(releaseId: string, items: readonly NewReleaseItem[]): Promise<void> {
      if (items.length === 0) {
        return;
      }
      done(
        await db
          .from('release_items')
          .insert(items.map((item) => ({ ...item, release_id: releaseId }))),
        at('release_items', 'addItems'),
      );
    },

    async listComponents(releaseId: string): Promise<ReleaseComponentRow[]> {
      return listAll(
        () =>
          db
            .from('release_components')
            .select()
            .eq('release_id', releaseId)
            .order('component_result_id'),
        at('release_components', 'listComponents'),
      );
    },

    /**
     * Links component results to a candidate release. Each result's resolved events and
     * explanations must already be written: once a result is linked, they are frozen.
     */
    async linkComponents(releaseId: string, componentResultIds: readonly string[]): Promise<void> {
      if (componentResultIds.length === 0) {
        return;
      }
      done(
        await db.from('release_components').insert(
          componentResultIds.map((componentResultId) => ({
            release_id: releaseId,
            component_result_id: componentResultId,
          })),
        ),
        at('release_components', 'linkComponents'),
      );
    },

    async listSearchDocuments(releaseId: string): Promise<ReleaseSearchDocumentRow[]> {
      return listAll(
        () =>
          db
            .from('release_search_documents')
            .select()
            .eq('release_id', releaseId)
            .order('target_type')
            .order('target_id'),
        at('release_search_documents', 'listSearchDocuments'),
      );
    },

    /** Writes the search copies of a candidate. Each row names its own `release_id`. */
    async addSearchDocuments(documents: readonly NewReleaseSearchDocument[]): Promise<void> {
      if (documents.length === 0) {
        return;
      }
      done(
        await db.from('release_search_documents').insert([...documents]),
        at('release_search_documents', 'addSearchDocuments'),
      );
    },
  };
}

export type ReleaseRepo = ReturnType<typeof createReleaseRepo>;
