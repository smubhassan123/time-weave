import { describe, expect, it } from 'vitest';

import { allPinsOf, orPinned, pinsOf } from './public-pins';
import type { PublishedRelease } from './public-release';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

const release = { id: 'r-1', number: 1, normalizerVersion: '1' } as PublishedRelease;
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';

describe('pinned revisions', () => {
  it('start from the release items of one release and one type', async () => {
    const { db, queries } = createMockClient(
      respond([
        { item_id: A, revision: 3 },
        { item_id: B, revision: 1 },
      ]),
    );
    const pins = await pinsOf(db, release, 'entity', [A, B, A]);
    expect([...pins]).toEqual([
      [A, 3],
      [B, 1],
    ]);
    expect(queries).toEqual([
      expectedQuery(
        'release_items',
        ['select', 'item_id, revision'],
        ['eq', 'release_id', 'r-1'],
        ['eq', 'item_type', 'entity'],
        ['in', 'item_id', [A, B]],
        ['limit', 2],
      ),
    ]);
  });

  it('read a long list in chunks, never in one request', async () => {
    const ids = Array.from(
      { length: 120 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    );
    const { db, queries } = createMockClient();
    await pinsOf(db, release, 'event', ids);
    expect(queries).toHaveLength(3);
    expect(queries.every((query) => query.table === 'release_items')).toBe(true);
  });

  it('list every pin of a type in a total order', async () => {
    const { db, queries } = createMockClient(respond([{ item_id: A, revision: 2 }]));
    expect([...(await allPinsOf(db, release, 'reading_path'))]).toEqual([[A, 2]]);
    expect(queries[0]).toEqual(
      expectedQuery(
        'release_items',
        ['select', 'item_id, revision'],
        ['eq', 'release_id', 'r-1'],
        ['eq', 'item_type', 'reading_path'],
        ['order', 'item_id'],
        ['range', 0, 999],
      ),
    );
  });

  it('become an or-filter of (id, revision) pairs, and refuse an id that is not a uuid', () => {
    expect(
      orPinned('entity_id', [
        [A, 3],
        [B, 1],
      ]),
    ).toBe(`and(entity_id.eq.${A},revision.eq.3),and(entity_id.eq.${B},revision.eq.1)`);
    expect(() => orPinned('entity_id', [['x),or(id.neq.0', 1]])).toThrow(RangeError);
  });
});
