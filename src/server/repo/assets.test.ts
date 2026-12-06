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

  it('insertPending keeps the id the key is made from and the hash the file must have', async () => {
    const hash = 'c'.repeat(64);
    const { db, queries } = createMockClient(respond({ id: 'a1' }));
    await createAssetRepo(db).insertPending({
      id: 'a1',
      content_hash: hash,
      storage_key: 'tmp/a1',
      media_type: 'image/png',
      byte_size: 1,
      original_filename: 'a.png',
    });
    expect(queries[0]?.calls[0]).toEqual({
      method: 'insert',
      args: [
        {
          id: 'a1',
          content_hash: hash,
          storage_key: 'tmp/a1',
          media_type: 'image/png',
          byte_size: 1,
          original_filename: 'a.png',
          status: 'pending',
        },
      ],
    });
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

  it('getMany reads the assets with these ids, a chunk at a time', async () => {
    const ids = Array.from({ length: 320 }, (_, n) => `a${String(n)}`);
    const { db, queries } = createMockClient(
      respond([{ id: 'a1' }]),
      respond([{ id: 'a151' }]),
      respond([]),
    );
    expect(await createAssetRepo(db).getMany(ids)).toHaveLength(2);
    expect(queries.map((query) => query.calls)).toEqual([
      [
        { method: 'select', args: [] },
        { method: 'in', args: ['id', ids.slice(0, 150)] },
      ],
      [
        { method: 'select', args: [] },
        { method: 'in', args: ['id', ids.slice(150, 300)] },
      ],
      [
        { method: 'select', args: [] },
        { method: 'in', args: ['id', ids.slice(300)] },
      ],
    ]);
  });

  it('released asks the release-pinned function, and answers null when the release holds no such file', async () => {
    const held = createMockClient(
      respond([{ storage_key: 'assets/a1', media_type: 'image/png', content_hash: 'h' }]),
    );
    expect(await createAssetRepo(held.db).released('r1', 'a1')).toEqual({
      storage_key: 'assets/a1',
      media_type: 'image/png',
      content_hash: 'h',
    });
    expect(held.rpcs).toEqual([
      { fn: 'tw_released_asset', args: { p_release_id: 'r1', p_asset_id: 'a1' } },
    ]);
    const none = createMockClient(respond([]));
    expect(await createAssetRepo(none.db).released('r1', 'a2')).toBeNull();
  });
});
