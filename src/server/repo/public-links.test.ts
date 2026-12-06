import { describe, expect, it } from 'vitest';

import { createPublicLinksRepo } from './public-links';
import type { PublishedRelease } from './public-release';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

const release = { id: 'r-9', number: 9, normalizerVersion: '1' } as PublishedRelease;
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const C = '00000000-0000-4000-8000-000000000003';

const entity = (id: string, redirectTo: string | null, archived = redirectTo !== null) => ({
  id,
  archived_at: archived ? '2026-12-01T00:00:00Z' : null,
  redirect_to_entity_id: redirectTo,
});

describe('the items a release has', () => {
  it('are told in one read of its pins for each kind of item', async () => {
    const { db, queries } = createMockClient(
      respond([
        { item_id: A, revision: 1 },
        { item_id: B, revision: 3 },
      ]),
    );
    expect([...(await createPublicLinksRepo(db).pinnedAmong(release, 'event', [A, B, C]))]).toEqual(
      [A, B],
    );
    expect(queries).toHaveLength(1);
    expect(queries[0]?.calls).toContainEqual({ method: 'eq', args: ['item_type', 'event'] });
  });
});

describe('the trail of an old link', () => {
  it('finds an item the release has by its id, reading only the columns old links need', async () => {
    const { db, queries } = createMockClient(
      respond(entity(A, null)),
      respond([{ item_id: A, revision: 2 }]),
    );
    expect(await createPublicLinksRepo(db).trail(release, 'entity', { id: A })).toEqual({
      id: A,
      archived: false,
      pinned: A,
    });
    expect(queries[0]).toEqual(
      expectedQuery(
        'entities',
        ['select', 'id, archived_at, redirect_to_entity_id'],
        ['eq', 'id', A],
        ['maybeSingle'],
      ),
    );
    expect(queries[1]?.table).toBe('release_items');
    expect(queries[1]?.calls).toContainEqual({ method: 'eq', args: ['release_id', 'r-9'] });
  });

  it('finds an item by its slug', async () => {
    const { db, queries } = createMockClient(
      respond(entity(A, null)),
      respond([{ item_id: A, revision: 1 }]),
    );
    const trail = await createPublicLinksRepo(db).trail(release, 'entity', { slug: 'abu-bakr' });
    expect(trail?.id).toBe(A);
    expect(queries[0]?.calls).toContainEqual({ method: 'eq', args: ['slug', 'abu-bakr'] });
  });

  it('reads a passage from the passages table, which has no redirect to follow', async () => {
    const { db, queries } = createMockClient(
      respond({ id: A, archived_at: '2026-12-01T00:00:00Z' }),
      respond([]),
    );
    expect(await createPublicLinksRepo(db).trail(release, 'passage', { slug: 'trench' })).toEqual({
      id: A,
      archived: true,
      pinned: null,
    });
    expect(queries[0]).toEqual(
      expectedQuery(
        'passages',
        ['select', 'id, archived_at'],
        ['eq', 'slug', 'trench'],
        ['maybeSingle'],
      ),
    );
  });

  it('reads an event from the events table', async () => {
    const { db, queries } = createMockClient(
      respond({ id: A, archived_at: null, redirect_to_event_id: null }),
      respond([{ item_id: A, revision: 1 }]),
    );
    await createPublicLinksRepo(db).trail(release, 'event', { id: A });
    expect(queries[0]).toEqual(
      expectedQuery(
        'events',
        ['select', 'id, archived_at, redirect_to_event_id'],
        ['eq', 'id', A],
        ['maybeSingle'],
      ),
    );
    expect(queries[1]?.calls).toContainEqual({ method: 'eq', args: ['item_type', 'event'] });
  });

  it('reads a reading path from the reading paths, which have no merge to follow', async () => {
    const { db, queries } = createMockClient(
      respond({ id: A, archived_at: '2026-12-01T00:00:00Z' }),
      respond([]),
    );
    expect(await createPublicLinksRepo(db).trail(release, 'reading_path', { id: A })).toEqual({
      id: A,
      archived: true,
      pinned: null,
    });
    expect(queries[0]).toEqual(
      expectedQuery(
        'reading_paths',
        ['select', 'id, archived_at'],
        ['eq', 'id', A],
        ['maybeSingle'],
      ),
    );
    expect(queries[1]?.calls).toContainEqual({ method: 'eq', args: ['item_type', 'reading_path'] });
  });

  it('is nothing for an id or slug no item has', async () => {
    const { db } = createMockClient(respond(null));
    expect(await createPublicLinksRepo(db).trail(release, 'entity', { id: A })).toBeNull();
  });

  it('follows a merge to the first item the release has', async () => {
    const { db, queries } = createMockClient(
      respond(entity(A, B)),
      respond(entity(B, C)),
      respond(entity(C, null)),
      respond([{ item_id: C, revision: 4 }]),
    );
    expect(await createPublicLinksRepo(db).trail(release, 'entity', { id: A })).toEqual({
      id: A,
      archived: true,
      pinned: C,
    });
    expect(queries[3]?.calls).toContainEqual({ method: 'in', args: ['item_id', [A, B, C]] });
  });

  it('prefers the item itself when the release still has it, archived since or not', async () => {
    const { db } = createMockClient(
      respond(entity(A, B)),
      respond(entity(B, null)),
      respond([
        { item_id: A, revision: 1 },
        { item_id: B, revision: 1 },
      ]),
    );
    expect((await createPublicLinksRepo(db).trail(release, 'entity', { id: A }))?.pinned).toBe(A);
  });

  it('stops at a loop, and at a redirect to nothing', async () => {
    const loop = createMockClient(respond(entity(A, B)), respond(entity(B, A)), respond([]));
    expect(await createPublicLinksRepo(loop.db).trail(release, 'entity', { id: A })).toEqual({
      id: A,
      archived: true,
      pinned: null,
    });
    expect(loop.queries).toHaveLength(3);

    const gone = createMockClient(respond(entity(A, B)), respond(null), respond([]));
    expect((await createPublicLinksRepo(gone.db).trail(release, 'entity', { id: A }))?.pinned).toBe(
      null,
    );
  });

  it('gives up on a chain that is too long to be a merge', async () => {
    const ids = Array.from(
      { length: 20 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    );
    const { db, queries } = createMockClient(
      ...ids.slice(0, 10).map((id, n) => respond(entity(id, ids[n + 1] ?? null))),
      respond([]),
    );
    await createPublicLinksRepo(db).trail(release, 'entity', { id: ids[0] ?? A });
    // Ten identities, then one read of the pins.
    expect(queries.filter((query) => query.table === 'entities')).toHaveLength(10);
  });
});

describe('the last title of an item', () => {
  it('is the name in the newest published release that had it', async () => {
    const { db, queries } = createMockClient(
      respond([
        { release_id: 'r-3', revision: 1 },
        { release_id: 'r-5', revision: 2 },
      ]),
      respond([
        { id: 'r-3', number: 3 },
        { id: 'r-5', number: 5 },
      ]),
      respond({ display_name: 'The Siege' }),
    );
    expect(await createPublicLinksRepo(db).lastTitle('entity', A)).toBe('The Siege');
    expect(queries[1]?.calls).toContainEqual({ method: 'not', args: ['published_at', 'is', null] });
    expect(queries[2]).toEqual(
      expectedQuery(
        'entity_versions',
        ['select', 'display_name'],
        ['eq', 'entity_id', A],
        ['eq', 'revision', 2],
        ['maybeSingle'],
      ),
    );
  });

  it('reads an event’s title from its versions', async () => {
    const { db, queries } = createMockClient(
      respond([{ release_id: 'r-3', revision: 7 }]),
      respond([{ id: 'r-3', number: 3 }]),
      respond({ title: 'Siege of Medina' }),
    );
    expect(await createPublicLinksRepo(db).lastTitle('event', A)).toBe('Siege of Medina');
    expect(queries[2]?.table).toBe('event_versions');
  });

  it('reads a reading path’s title from its versions', async () => {
    const { db, queries } = createMockClient(
      respond([{ release_id: 'r-3', revision: 4 }]),
      respond([{ id: 'r-3', number: 3 }]),
      respond({ title: 'The road to Badr' }),
    );
    expect(await createPublicLinksRepo(db).lastTitle('reading_path', A)).toBe('The road to Badr');
    expect(queries[2]).toEqual(
      expectedQuery(
        'reading_path_versions',
        ['select', 'title'],
        ['eq', 'path_id', A],
        ['eq', 'revision', 4],
        ['maybeSingle'],
      ),
    );
  });

  it('titles a passage by its reference at the revision the release pinned', async () => {
    const { db, queries } = createMockClient(
      respond([{ release_id: 'r-3', revision: 2 }]),
      respond([{ id: 'r-3', number: 3 }]),
      respond({
        kind: 'quran',
        surah: 33,
        first_ayah: 9,
        last_ayah: 10,
        collection_key: null,
        hadith_number: null,
      }),
    );
    expect(await createPublicLinksRepo(db).lastTitle('passage', A)).toBe('33:9-10');
    expect(queries[2]).toEqual(
      expectedQuery(
        'passage_versions',
        ['select', 'kind, surah, first_ayah, last_ayah, collection_key, hadith_number'],
        ['eq', 'passage_id', A],
        ['eq', 'revision', 2],
        ['maybeSingle'],
      ),
    );
  });

  it('titles a hadith with the name of its collection', async () => {
    const { db, queries } = createMockClient(
      respond([{ release_id: 'r-3', revision: 1 }]),
      respond([{ id: 'r-3', number: 3 }]),
      respond({
        kind: 'hadith',
        surah: null,
        first_ayah: null,
        last_ayah: null,
        collection_key: 'abu-dawud',
        hadith_number: 7,
      }),
      respond({ key: 'abu-dawud', name_en: 'Abu Dawud' }),
    );
    expect(await createPublicLinksRepo(db).lastTitle('passage', A)).toBe('Abu Dawud 7');
    expect(queries[3]?.table).toBe('hadith_collections');
  });

  it('is nothing for an item no published release had', async () => {
    expect(
      await createPublicLinksRepo(createMockClient(respond([])).db).lastTitle('event', A),
    ).toBeNull();
    // Its only release is a candidate: the release read finds none published.
    const candidate = createMockClient(respond([{ release_id: 'r-1', revision: 1 }]), respond([]));
    expect(await createPublicLinksRepo(candidate.db).lastTitle('entity', A)).toBeNull();
  });
});
