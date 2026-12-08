import { describe, expect, it } from 'vitest';

import { PLACE_PLAN_COLUMNS, createPlaceRepo } from './places';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('places', {
  create: createPlaceRepo,
  planColumns: PLACE_PLAN_COLUMNS,
  versionTable: 'place_versions',
  currentFunction: 'tw_current_place_versions',
  keyColumn: 'place_id',
  sample: (key, revision) => ({
    place_id: key,
    revision,
    name: 'Makkah',
    original_script_name: null,
    approx_lat: 21.4,
    approx_lon: 39.8,
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('place identity', () => {
  it('get reads one row by id', async () => {
    const { db, queries } = createMockClient(respond({ id: 'p1' }));
    expect(await createPlaceRepo(db).get('p1')).toEqual({ id: 'p1' });
    expect(queries).toEqual([
      expectedQuery('places', ['select'], ['eq', 'id', 'p1'], ['maybeSingle']),
    ]);
  });

  it('list hides archived places unless asked', async () => {
    const hidden = createMockClient(respond([]));
    await createPlaceRepo(hidden.db).list();
    expect(hidden.queries).toEqual([
      expectedQuery(
        'places',
        ['select'],
        ['is', 'archived_at', null],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
    const all = createMockClient(respond([]));
    await createPlaceRepo(all.db).list({ includeArchived: true });
    expect(all.queries).toEqual([
      expectedQuery(
        'places',
        ['select'],
        ['order', 'created_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('setArchived updates only archived_at, and fails with not_found when no row matches', async () => {
    const { db, queries } = createMockClient(respond({ id: 'p1' }));
    await createPlaceRepo(db).setArchived('p1', '2026-02-01T00:00:00Z');
    expect(queries).toEqual([
      expectedQuery(
        'places',
        ['update', { archived_at: '2026-02-01T00:00:00Z' }],
        ['eq', 'id', 'p1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
    const missing = createMockClient(respond(null));
    await expect(createPlaceRepo(missing.db).setArchived('nope', null)).rejects.toMatchObject({
      kind: 'not_found',
    });
  });

  it('has no way to change or delete a version', () => {
    const repo = createPlaceRepo(createMockClient().db);
    expect(Object.keys(repo).filter((name) => /update|delete|remove/i.test(name))).toEqual([]);
  });
});
