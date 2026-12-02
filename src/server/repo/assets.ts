import 'server-only';

import type { Db, TableInsert, TableRow } from './db';
import { listAll, maybeRow, row } from './outcome';

export type AssetRow = TableRow<'assets'>;
export type AssetStatus = AssetRow['status'];

/** A new upload. It starts `pending` under a `tmp/` key; the database refuses anything else. */
export type NewPendingAsset = Pick<
  TableInsert<'assets'>,
  'storage_key' | 'media_type' | 'byte_size' | 'original_filename'
>;

/** What verification adds: the SHA-256 hash and the permanent `assets/` key. */
export interface AssetVerification {
  readonly content_hash: string;
  readonly storage_key: string;
}

const at = (operation: string) => ({ table: 'assets', operation });

/**
 * Asset metadata. The files themselves live in Storage and are handled elsewhere. A pending
 * asset becomes verified (or rejected) once; after that the row is frozen, and a verified
 * asset cannot be deleted. Storage clean-up (M46) adds its own delete.
 */
export function createAssetRepo(db: Db) {
  return {
    async get(id: string): Promise<AssetRow | null> {
      return maybeRow(await db.from('assets').select().eq('id', id).maybeSingle(), at('get'));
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
