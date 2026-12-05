import 'server-only';

import type { AssetDeps } from '../assets';

type AssetRow = NonNullable<Awaited<ReturnType<AssetDeps['assets']['get']>>>;

/**
 * In-memory stand-ins for the asset repository and the bucket, as far as the upload service
 * uses them: rows by id, objects by key, and every Storage call in order. Like the database,
 * a verified row cannot change again.
 */
export function createMemoryAssets() {
  const rows = new Map<string, AssetRow>();
  const objects = new Map<string, Uint8Array>();
  const calls: string[] = [];

  const deps: AssetDeps = {
    assets: {
      get: (id) => Promise.resolve(rows.get(id) ?? null),
      insertPending: (asset) => {
        const row: AssetRow = {
          id: asset.id ?? crypto.randomUUID(),
          storage_key: asset.storage_key,
          content_hash: asset.content_hash ?? null,
          media_type: asset.media_type,
          byte_size: asset.byte_size,
          original_filename: asset.original_filename ?? null,
          status: 'pending',
          created_at: '2026-12-05T00:00:00.000Z',
        };
        rows.set(row.id, row);
        return Promise.resolve(row);
      },
      markVerified: (id, verification) => {
        const row = rows.get(id);
        if (row === undefined || row.status === 'verified') {
          throw new Error('a verified asset is immutable');
        }
        const verified = { ...row, status: 'verified', ...verification };
        rows.set(id, verified);
        return Promise.resolve(verified);
      },
      markRejected: (id) => {
        const row = rows.get(id);
        if (row === undefined) {
          throw new Error('no such asset');
        }
        const rejected = { ...row, status: 'rejected' };
        rows.set(id, rejected);
        return Promise.resolve(rejected);
      },
    },
    files: {
      createUploadUrl: (key) => {
        calls.push(`url ${key}`);
        return Promise.resolve(`https://storage.test/upload/${key}?token=t`);
      },
      download: (key) => Promise.resolve(objects.get(key) ?? null),
      put: (key, bytes) => {
        calls.push(`put ${key}`);
        objects.set(key, bytes);
        return Promise.resolve();
      },
      move: (from, to) => {
        calls.push(`move ${from} ${to}`);
        const bytes = objects.get(from);
        if (bytes === undefined) {
          throw new Error(`no object ${from}`);
        }
        objects.delete(from);
        objects.set(to, bytes);
        return Promise.resolve();
      },
    },
  };
  return { deps, rows, objects, calls };
}
