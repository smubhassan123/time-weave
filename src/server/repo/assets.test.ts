import { describe, expect, it } from 'vitest';

import { createAssetRepo } from './assets';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

describe('asset repository', () => {
  it('get and getByStorageKey read at most one row', async () => {
    const get = createMockClient(respond(null));
    expect(await createAssetRepo(get.db).get('a1')).toBeNull();
    expect(get.queries).toEqual([
      expectedQuery('assets', ['select'], ['eq', 'id', 'a1'], ['maybeSingle']),
    ]);
    const byKey = createMockClient(respond({ id: 'a1' }));
    await createAssetRepo(byKey.db).getByStorageKey('tmp/abc');
    expect(byKey.queries).toEqual([
      expectedQuery('assets', ['select'], ['eq', 'storage_key', 'tmp/abc'], ['maybeSingle']),
    ]);
  });

  it('listByStatus reads one status in a stable order', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createAssetRepo(db).listByStatus('pending');
    expect(queries).toEqual([
      expectedQuery(
        'assets',
        ['select'],
        ['eq', 'status', 'pending'],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('insertPending always starts an upload as pending', async () => {
    const { db, queries } = createMockClient(respond({ id: 'a1' }));
    await createAssetRepo(db).insertPending({
      storage_key: 'tmp/abc',
      media_type: 'image/png',
      byte_size: 1234,
    });
    expect(queries).toEqual([
      expectedQuery(
        'assets',
        [
          'insert',
          {
            storage_key: 'tmp/abc',
            media_type: 'image/png',
            byte_size: 1234,
            original_filename: null,
            status: 'pending',
          },
        ],
        ['select'],
        ['single'],
      ),
    ]);
  });

  it('markVerified writes the hash and the permanent key together', async () => {
    const hash = 'a'.repeat(64);
    const { db, queries } = createMockClient(respond({ id: 'a1' }));
    await createAssetRepo(db).markVerified('a1', {
      content_hash: hash,
      storage_key: `assets/${hash}`,
    });
    expect(queries).toEqual([
      expectedQuery(
        'assets',
        ['update', { status: 'verified', content_hash: hash, storage_key: `assets/${hash}` }],
        ['eq', 'id', 'a1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('markVerified on a frozen row surfaces the trigger refusal as immutable', async () => {
    const { db } = createMockClient(respondError('23001', 'a verified asset is immutable'));
    await expect(
      createAssetRepo(db).markVerified('a1', {
        content_hash: 'b'.repeat(64),
        storage_key: 'assets/x',
      }),
    ).rejects.toMatchObject({ kind: 'immutable', operation: 'markVerified' });
  });

  it('markRejected sets only the status', async () => {
    const { db, queries } = createMockClient(respond({ id: 'a1' }));
    await createAssetRepo(db).markRejected('a1');
    expect(queries[0]?.calls[0]).toEqual({ method: 'update', args: [{ status: 'rejected' }] });
  });
});
