import { describe, expect, it } from 'vitest';

import { PASSAGE_PLAN_COLUMNS, createPassageRepo } from './passages';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';
import { describeVersionedRepo } from './testing/versioned-contract';

describeVersionedRepo('passages', {
  create: createPassageRepo,
  planColumns: PASSAGE_PLAN_COLUMNS,
  versionTable: 'passage_versions',
  currentFunction: 'tw_current_passage_versions',
  keyColumn: 'passage_id',
  sample: (key, revision) => ({
    passage_id: key,
    revision,
    kind: 'quran',
    surah: 33,
    first_ayah: 9,
    last_ayah: 10,
    collection_key: null,
    hadith_number: null,
    arabic: 'x',
    transliteration: null,
    translation: 'y',
    source_id: null,
    note: null,
    note_schema_version: null,
    note_text: null,
    note_search: null,
    note_refs: null,
    era_key: null,
    created_at: '2026-01-01T00:00:00Z',
  }),
});

describe('passage identity', () => {
  it('get, getBySlug, list and setArchived build the expected queries', async () => {
    const get = createMockClient(respond({ id: 'p1' }));
    await createPassageRepo(get.db).get('p1');
    expect(get.queries).toEqual([
      expectedQuery('passages', ['select'], ['eq', 'id', 'p1'], ['maybeSingle']),
    ]);
    const bySlug = createMockClient(respond(null));
    expect(await createPassageRepo(bySlug.db).getBySlug('quran-33-9-10')).toBeNull();
    expect(bySlug.queries).toEqual([
      expectedQuery('passages', ['select'], ['eq', 'slug', 'quran-33-9-10'], ['maybeSingle']),
    ]);
    const list = createMockClient(respond([]));
    await createPassageRepo(list.db).list();
    expect(list.queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'is',
      'order',
      'order',
      'range',
    ]);
    const archive = createMockClient(respond({ id: 'p1' }));
    await createPassageRepo(archive.db).setArchived('p1', '2026-01-01T00:00:00Z');
    expect(archive.queries).toEqual([
      expectedQuery(
        'passages',
        ['update', { archived_at: '2026-01-01T00:00:00Z' }],
        ['eq', 'id', 'p1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });
});

describe('passage links', () => {
  it('listLinks reads the links of one passage revision', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createPassageRepo(db).listLinks('p1', 2);
    expect(queries).toEqual([
      expectedQuery(
        'passage_links',
        ['select'],
        ['eq', 'passage_id', 'p1'],
        ['eq', 'passage_revision', 2],
        ['order', 'event_id'],
        ['order', 'relation'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listLinksOf reads the links of many revisions, 50 revisions to a request', async () => {
    const revisions = Array.from({ length: 51 }, (_, n) => ({
      passageId: `p${String(n)}`,
      revision: 3,
    }));
    const { db, queries } = createMockClient(respond([{ event_id: 'e1' }]), respond([]));
    expect(await createPassageRepo(db).listLinksOf(revisions)).toEqual([{ event_id: 'e1' }]);
    expect(queries.map((query) => query.calls.map((call) => call.method))).toEqual([
      ['select', 'or', 'order', 'order', 'order', 'order', 'range'],
      ['select', 'or', 'order', 'order', 'order', 'order', 'range'],
    ]);
    expect(queries[0]?.calls[1]?.args).toEqual([
      revisions
        .slice(0, 50)
        .map((link) => `and(passage_id.eq.${link.passageId},passage_revision.eq.3)`)
        .join(','),
    ]);
    const none = createMockClient();
    expect(await createPassageRepo(none.db).listLinksOf([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('listLinksReferencingEvent reads every revision that links an event', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createPassageRepo(db).listLinksReferencingEvent('e1');
    expect(queries).toEqual([
      expectedQuery(
        'passage_links',
        ['select'],
        ['eq', 'event_id', 'e1'],
        ['order', 'passage_id'],
        ['order', 'passage_revision'],
        ['order', 'relation'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('appendLinks sends nothing for no links, and inserts the rest as given', async () => {
    const none = createMockClient();
    await createPassageRepo(none.db).appendLinks([]);
    expect(none.queries).toEqual([]);
    const link = {
      passage_id: 'p1',
      passage_revision: 2,
      event_id: 'e1',
      relation: 'about',
    };
    const some = createMockClient(respond(null));
    await createPassageRepo(some.db).appendLinks([link]);
    expect(some.queries).toEqual([expectedQuery('passage_links', ['insert', [link]])]);
  });
});

describe('hadith collections', () => {
  it('getCollection reads one collection by key', async () => {
    const { db, queries } = createMockClient(respond({ key: 'bukhari' }));
    expect(await createPassageRepo(db).getCollection('bukhari')).toEqual({ key: 'bukhari' });
    expect(queries).toEqual([
      expectedQuery('hadith_collections', ['select'], ['eq', 'key', 'bukhari'], ['maybeSingle']),
    ]);
  });

  it('addCollection inserts one and answers with the row', async () => {
    const collection = { key: 'darimi', name_en: 'Darimi' };
    const { db, queries } = createMockClient(respond(collection));
    expect(await createPassageRepo(db).addCollection(collection)).toEqual(collection);
    expect(queries).toEqual([
      expectedQuery('hadith_collections', ['insert', collection], ['select'], ['single']),
    ]);
  });
});
