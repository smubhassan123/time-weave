import { describe, expect, it } from 'vitest';

import { COMPARISON_PLAN_COLUMNS, createFeaturedComparisonRepo } from './featured-comparisons';
import { createMockClient, expectedQuery, respond } from './testing/mock-client';

function stored(revision: number, viewWindow: unknown, id = 'f1') {
  return {
    featured_comparison_id: id,
    revision,
    title: 'Two leaders',
    summary: null,
    entity_ids: ['e1', 'e2'],
    mode: 'lanes',
    view_window: viewWindow,
    display_calendars: ['hijri', 'ce'],
    created_at: '2026-01-01T00:00:00Z',
  };
}

describe('featured comparison identity', () => {
  it('get, getBySlug, list and updateIdentity build the expected queries', async () => {
    const get = createMockClient(respond({ id: 'f1' }));
    await createFeaturedComparisonRepo(get.db).get('f1');
    expect(get.queries).toEqual([
      expectedQuery('featured_comparisons', ['select'], ['eq', 'id', 'f1'], ['maybeSingle']),
    ]);
    const bySlug = createMockClient(respond(null));
    await createFeaturedComparisonRepo(bySlug.db).getBySlug('two-leaders');
    expect(bySlug.queries[0]?.calls[1]).toEqual({ method: 'eq', args: ['slug', 'two-leaders'] });
    const list = createMockClient(respond([]));
    await createFeaturedComparisonRepo(list.db).list();
    expect(list.queries[0]?.calls[1]).toEqual({ method: 'is', args: ['archived_at', null] });
    const update = createMockClient(respond({ id: 'f1' }));
    await createFeaturedComparisonRepo(update.db).updateIdentity('f1', { readiness: 'ready' });
    expect(update.queries[0]?.calls[0]).toEqual({
      method: 'update',
      args: [{ readiness: 'ready' }],
    });
  });
});

describe('featured comparison versions', () => {
  it('finds the versions that list an entity as a life, in any revision', async () => {
    const { db, queries } = createMockClient(respond([stored(1, null)]));
    const versions = await createFeaturedComparisonRepo(db).listVersionsWithEntity('e1');
    expect(versions).toEqual([stored(1, null)]);
    expect(queries).toEqual([
      expectedQuery(
        'featured_comparison_versions',
        ['select'],
        ['contains', 'entity_ids', ['e1']],
        ['order', 'featured_comparison_id'],
        ['order', 'revision', { ascending: false }],
        ['range', 0, 999],
      ),
    ]);
  });

  it('getCurrent decodes the view window and keeps every other column', async () => {
    const { db, queries } = createMockClient(respond(stored(2, '[-42521587200,-42521500800)')));
    const version = await createFeaturedComparisonRepo(db).getCurrent('f1');
    expect(version).toEqual({
      ...stored(2, null),
      view_window: {
        lower: '-42521587200',
        lowerInclusive: true,
        upper: '-42521500800',
        upperInclusive: false,
      },
    });
    expect(queries).toEqual([
      expectedQuery(
        'featured_comparison_versions',
        ['select'],
        ['eq', 'featured_comparison_id', 'f1'],
        ['order', 'revision', { ascending: false }],
        ['limit', 1],
        ['maybeSingle'],
      ),
    ]);
  });

  it('a null view window stays null, and a missing version is null', async () => {
    const withNull = createMockClient(respond(stored(1, null)));
    expect(
      (await createFeaturedComparisonRepo(withNull.db).getVersion('f1', 1))?.view_window,
    ).toBeNull();
    const missing = createMockClient(respond(null));
    expect(await createFeaturedComparisonRepo(missing.db).getCurrent('f1')).toBeNull();
  });

  it('keeps unbounded sides as null', async () => {
    const { db } = createMockClient(respond(stored(1, '(100,)')));
    expect((await createFeaturedComparisonRepo(db).getCurrent('f1'))?.view_window).toEqual({
      lower: '100',
      lowerInclusive: false,
      upper: null,
      upperInclusive: false,
    });
  });

  it('reports a window the codec cannot read as invalid_data, naming the row', async () => {
    for (const bad of ['empty', '[5,5)', 'NaN', 42]) {
      const { db } = createMockClient(respond(stored(2, bad)));
      await expect(createFeaturedComparisonRepo(db).getCurrent('f1')).rejects.toMatchObject({
        kind: 'invalid_data',
        table: 'featured_comparison_versions',
      });
    }
    const { db } = createMockClient(respond(stored(2, 'oops')));
    await expect(createFeaturedComparisonRepo(db).getCurrent('f1')).rejects.toThrow(
      /f1 revision 2/,
    );
  });

  it('getCurrentMany keeps the highest revision of each id and decodes it', async () => {
    const { db, queries } = createMockClient(
      respond([stored(2, '[1,2)', 'a'), stored(1, '[0,1)', 'a'), stored(1, null, 'b')]),
    );
    const found = await createFeaturedComparisonRepo(db).getCurrentMany(['a', 'b']);
    expect(found.map((version) => [version.featured_comparison_id, version.revision])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
    expect(queries[0]?.calls.map((call) => call.method)).toEqual([
      'select',
      'in',
      'order',
      'order',
      'range',
    ]);
    const none = createMockClient();
    expect(await createFeaturedComparisonRepo(none.db).getCurrentMany([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('getCurrentManyForPlan asks for the plan columns only and decodes the window', async () => {
    const { db, queries } = createMockClient(
      respond([
        { featured_comparison_id: 'a', revision: 2, title: 'T', view_window: '[1,2)' },
        { featured_comparison_id: 'a', revision: 1, title: 'T', view_window: null },
      ]),
    );
    const found = await createFeaturedComparisonRepo(db).getCurrentManyForPlan(['a']);
    expect(found).toEqual([
      {
        featured_comparison_id: 'a',
        revision: 2,
        title: 'T',
        view_window: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      },
    ]);
    expect(queries).toEqual([
      expectedQuery(
        'featured_comparison_versions',
        ['select', COMPARISON_PLAN_COLUMNS],
        ['in', 'featured_comparison_id', ['a']],
        ['order', 'featured_comparison_id'],
        ['order', 'revision', { ascending: false }],
        ['range', 0, 999],
      ),
    ]);
    expect(COMPARISON_PLAN_COLUMNS).not.toContain('*');
    const none = createMockClient();
    expect(await createFeaturedComparisonRepo(none.db).getCurrentManyForPlan([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('listVersions decodes every revision, newest first', async () => {
    const { db, queries } = createMockClient(respond([stored(2, '[1,2]'), stored(1, null)]));
    const found = await createFeaturedComparisonRepo(db).listVersions('f1');
    expect(found.map((version) => version.view_window)).toEqual([
      { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: true },
      null,
    ]);
    expect(queries[0]?.calls.at(-1)).toEqual({ method: 'range', args: [0, 999] });
  });

  it('appendVersion writes the window as range text', async () => {
    const { db, queries } = createMockClient(respond(stored(3, '(,100]')));
    const written = await createFeaturedComparisonRepo(db).appendVersion({
      featured_comparison_id: 'f1',
      revision: 3,
      title: 'Two leaders',
      entity_ids: ['e1', 'e2'],
      view_window: { lower: null, lowerInclusive: false, upper: '100', upperInclusive: true },
    });
    expect(queries[0]?.calls[0]).toEqual({
      method: 'insert',
      args: [
        {
          featured_comparison_id: 'f1',
          revision: 3,
          title: 'Two leaders',
          entity_ids: ['e1', 'e2'],
          view_window: '(,100]',
        },
      ],
    });
    expect(written.view_window).toEqual({
      lower: null,
      lowerInclusive: false,
      upper: '100',
      upperInclusive: true,
    });
  });

  it('appendVersion writes null for no window, and leaves the column out when not given', async () => {
    const explicit = createMockClient(respond(stored(3, null)));
    await createFeaturedComparisonRepo(explicit.db).appendVersion({
      featured_comparison_id: 'f1',
      revision: 3,
      title: 'x',
      entity_ids: ['e1'],
      view_window: null,
    });
    expect(explicit.queries[0]?.calls[0]?.args[0]).toMatchObject({ view_window: null });
    const omitted = createMockClient(respond(stored(3, null)));
    await createFeaturedComparisonRepo(omitted.db).appendVersion({
      featured_comparison_id: 'f1',
      revision: 3,
      title: 'x',
      entity_ids: ['e1'],
    });
    expect(omitted.queries[0]?.calls[0]?.args[0]).not.toHaveProperty('view_window');
  });

  it('appendVersion refuses an empty or invalid window before sending anything', async () => {
    const { db, queries } = createMockClient();
    const repo = createFeaturedComparisonRepo(db);
    const base = { featured_comparison_id: 'f1', revision: 2, title: 'x', entity_ids: ['e1'] };
    await expect(
      repo.appendVersion({ ...base, view_window: { empty: true } as never }),
    ).rejects.toMatchObject({
      kind: 'invalid_data',
    });
    await expect(
      repo.appendVersion({
        ...base,
        view_window: { lower: '5', lowerInclusive: true, upper: '5', upperInclusive: false },
      }),
    ).rejects.toMatchObject({ kind: 'invalid_data' });
    expect(queries).toEqual([]);
  });
});
