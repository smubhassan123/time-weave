import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';

import type { Db, TableInsert, TableRow } from './db';
import { listAll, maybeRow, row, rows } from './outcome';

export type AssetRow = TableRow<'assets'>;
export type AssetStatus = AssetRow['status'];

/**
 * A new upload. It starts `pending` under a `tmp/` key; the database refuses anything else. The
 * id is given when the key is made from it, and the hash is the one the file must have (what the
 * browser computed): verification checks the file against it.
 */
export type NewPendingAsset = Pick<
  TableInsert<'assets'>,
  'id' | 'content_hash' | 'storage_key' | 'media_type' | 'byte_size' | 'original_filename'
>;

/** What the public asset route reads of a file a release holds: where it is and what it is. */
export type ReleasedAsset = Pick<AssetRow, 'storage_key' | 'media_type' | 'content_hash'>;

/** What verification adds: the SHA-256 hash and the permanent `assets/` key. */
export interface AssetVerification {
  readonly content_hash: string;
  readonly storage_key: string;
}

const at = (operation: string) => ({ table: 'assets', operation });

/**
 * Asset metadata. The files themselves live in Storage (`attachments.ts`). A pending asset
 * becomes verified (or rejected) once; after that the row is frozen, and a verified asset cannot
 * be deleted. Unverified rows are deleted only by the author's cleanup script (`npm run
 * cleanup`), which does not go through this repository.
 */
export function createAssetRepo(db: Db) {
  return {
    async get(id: string): Promise<AssetRow | null> {
      return maybeRow(await db.from('assets').select().eq('id', id).maybeSingle(), at('get'));
    },

    /** The assets with these ids that exist, in no particular order. */
    async getMany(ids: readonly string[]): Promise<AssetRow[]> {
      return inChunks(ids, async (chunk) =>
        rows(await db.from('assets').select().in('id', chunk), at('getMany')),
      );
    },

    /**
     * The file of an asset, only when the published release holds it: attached to a pinned event
     * revision, or in the rich text of a pinned event or entity (`tw_released_asset`, which
     * `service_role` alone may call). `null` for any other asset, whatever its id.
     */
    async released(releaseId: string, assetId: string): Promise<ReleasedAsset | null> {
      const found = rows(
        await db.rpc('tw_released_asset', { p_release_id: releaseId, p_asset_id: assetId }),
        at('released'),
      );
      return found[0] ?? null;
    },

    async getByStorageKey(storageKey: string): Promise<AssetRow | null> {
      return maybeRow(
        await db.from('assets').select().eq('storage_key', storageKey).maybeSingle(),
        at('getByStorageKey'),
      );
    },

    async listByStatus(status: AssetStatus): Promise<AssetRow[]> {
      return listAll(
        () => db.from('assets').select().eq('status', status).order('created_at').order('id'),
        at('listByStatus'),
      );
    },

    async insertPending(asset: NewPendingAsset): Promise<AssetRow> {
      return row(
        await db
          .from('assets')
          .insert({
            ...(asset.id === undefined ? {} : { id: asset.id }),
            ...(asset.content_hash === undefined ? {} : { content_hash: asset.content_hash }),
            storage_key: asset.storage_key,
            media_type: asset.media_type,
            byte_size: asset.byte_size,
            original_filename: asset.original_filename ?? null,
            status: 'pending',
          })
          .select()
          .single(),
        at('insertPending'),
      );
    },

    async markVerified(id: string, verification: AssetVerification): Promise<AssetRow> {
      return row(
        await db
          .from('assets')
          .update({
            status: 'verified',
            content_hash: verification.content_hash,
            storage_key: verification.storage_key,
          })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('markVerified'),
      );
    },

    async markRejected(id: string): Promise<AssetRow> {
      return row(
        await db.from('assets').update({ status: 'rejected' }).eq('id', id).select().maybeSingle(),
        at('markRejected'),
      );
    },
  };
}

export type AssetRepo = ReturnType<typeof createAssetRepo>;
