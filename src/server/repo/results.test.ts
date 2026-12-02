import { describe, expect, it } from 'vitest';

import { createResultRepo } from './results';
import type { ResolvedEvent } from './results';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

const window = (
  lower: string | null,
  lowerInclusive: boolean,
  upper: string | null,
  upperInclusive: boolean,
) => ({
  lower,
  lowerInclusive,
  upper,
  upperInclusive,
});

const event: ResolvedEvent = {
  component_result_id: 'c1',
  event_id: 'v1',
  start_window: window('-42521587200', true, '-42521500800', false),
  end_window: window('100', true, '100', true),
  start_bound_kind: 'bounded',
  end_bound_kind: 'exact',
  possible_extent: window('-42521587200', true, null, false),
  definite_core: { empty: true },
};

const stored = {
  component_result_id: 'c1',
  event_id: 'v1',
  start_window: '[-42521587200,-42521500800)',
  end_window: '[100,100]',
  start_bound_kind: 'bounded',
  end_bound_kind: 'exact',
  possible_extent: '[-42521587200,)',
  definite_core: 'empty',
};

describe('component results', () => {
  it('get and findByKey read at most one row', async () => {
    const get = createMockClient(respond({ id: 'c1' }));
    await createResultRepo(get.db).get('c1');
    expect(get.queries).toEqual([
      expectedQuery('component_results', ['select'], ['eq', 'id', 'c1'], ['maybeSingle']),
    ]);
    const key = createMockClient(respond(null));
    expect(
      await createResultRepo(key.db).findByKey({
        input_hash: 'h',
        normalizer_version: 'n',
        compiler_version: 'k',
        solver_version: 's',
      }),
    ).toBeNull();
    expect(key.queries).toEqual([
      expectedQuery(
        'component_results',
        ['select'],
        ['eq', 'input_hash', 'h'],
        ['eq', 'normalizer_version', 'n'],
        ['eq', 'compiler_version', 'k'],
        ['eq', 'solver_version', 's'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('insertResult sends only the result columns', async () => {
    const result = {
      input_hash: 'h',
      normalizer_version: 'n',
      compiler_version: 'k',
      solver_version: 's',
      point_count: 4,
      edge_count: 3,
      graph_artifact_key: 'graphs/h',
    };
    const { db, queries } = createMockClient(respond({ id: 'c1', ...result }));
    await createResultRepo(db).insertResult({ ...result, id: 'forced' } as typeof result);
    expect(queries).toEqual([
      expectedQuery('component_results', ['insert', result], ['select'], ['single']),
    ]);
  });

  it('insertResult reports an existing result for the same inputs as a conflict', async () => {
    const { db } = createMockClient(respondError('23505', 'duplicate key'));
    await expect(
      createResultRepo(db).insertResult({
        input_hash: 'h',
        normalizer_version: 'n',
        compiler_version: 'k',
        solver_version: 's',
        point_count: 1,
        edge_count: 0,
        graph_artifact_key: 'graphs/h',
      }),
    ).rejects.toMatchObject({ kind: 'conflict' });
  });
});

describe('resolved events', () => {
  it('insertResolvedEvents writes every window as range text, keeping both flags', async () => {
    const { db, queries } = createMockClient(respond(null));
    await createResultRepo(db).insertResolvedEvents([event]);
    expect(queries).toEqual([expectedQuery('resolved_events', ['insert', [stored]])]);
  });

  it('insertResolvedEvents sends nothing for no events', async () => {
    const { db, queries } = createMockClient();
    await createResultRepo(db).insertResolvedEvents([]);
    expect(queries).toEqual([]);
  });

  it('insertResolvedEvents refuses a window the database would refuse, before sending', async () => {
    const { db, queries } = createMockClient();
    await expect(
      createResultRepo(db).insertResolvedEvents([
        { ...event, start_window: window('5', true, '5', false) },
      ]),
    ).rejects.toMatchObject({ kind: 'invalid_data', table: 'resolved_events' });
    await expect(
      createResultRepo(db).insertResolvedEvents([
        { ...event, possible_extent: window('NaN', true, '5', true) },
      ]),
    ).rejects.toMatchObject({ kind: 'invalid_data' });
    expect(queries).toEqual([]);
  });

  it('insertResolvedEvents reports a write to a linked result as immutable', async () => {
    const { db } = createMockClient(
      respondError('23001', 'component result c1 is used by a release'),
    );
    await expect(createResultRepo(db).insertResolvedEvents([event])).rejects.toMatchObject({
      kind: 'immutable',
    });
  });

  it('listResolvedEvents decodes every window exactly', async () => {
    const { db, queries } = createMockClient(respond([stored]));
    expect(await createResultRepo(db).listResolvedEvents(['c1', 'c2'])).toEqual([event]);
    expect(queries).toEqual([
      expectedQuery(
        'resolved_events',
        ['select'],
        ['in', 'component_result_id', ['c1', 'c2']],
        ['order', 'component_result_id'],
        ['order', 'event_id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listResolvedEvents keeps null sides and a non-empty definite core', async () => {
    const { db } = createMockClient(
      respond([{ ...stored, start_window: '(,)', end_window: '(,5]', definite_core: '[1,2)' }]),
    );
    const [found] = await createResultRepo(db).listResolvedEvents(['c1']);
    expect(found?.start_window).toEqual(window(null, false, null, false));
    expect(found?.end_window).toEqual(window(null, false, '5', true));
    expect(found?.definite_core).toEqual(window('1', true, '2', false));
  });

  it('listResolvedEvents sends nothing for no result ids', async () => {
    const { db, queries } = createMockClient();
    expect(await createResultRepo(db).listResolvedEvents([])).toEqual([]);
    expect(queries).toEqual([]);
  });

  it('listResolvedEvents reports an unreadable or empty window as invalid_data', async () => {
    for (const bad of [{ start_window: 'empty' }, { end_window: '[1,' }, { possible_extent: 3 }]) {
      const { db } = createMockClient(respond([{ ...stored, ...bad }]));
      await expect(createResultRepo(db).listResolvedEvents(['c1'])).rejects.toMatchObject({
        kind: 'invalid_data',
        table: 'resolved_events',
      });
    }
  });
});

describe('bound explanations', () => {
  it('insertExplanations writes the rows as given, and nothing for none', async () => {
    const explanation = {
      component_result_id: 'c1',
      event_id: 'v1',
      endpoint: 'start',
      side: 'lower',
      chain: [],
    };
    const { db, queries } = createMockClient(respond(null));
    await createResultRepo(db).insertExplanations([explanation]);
    expect(queries).toEqual([expectedQuery('bound_explanations', ['insert', [explanation]])]);
    const none = createMockClient();
    await createResultRepo(none.db).insertExplanations([]);
    expect(none.queries).toEqual([]);
  });

  it('insertExplanations for an event that was not written is a reference error', async () => {
    const { db } = createMockClient(respondError('23503', 'foreign key violation'));
    await expect(
      createResultRepo(db).insertExplanations([
        { component_result_id: 'c1', event_id: 'nope', endpoint: 'end', side: 'upper', chain: [] },
      ]),
    ).rejects.toMatchObject({ kind: 'reference' });
  });

  it('listExplanations reads them in a stable order', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createResultRepo(db).listExplanations(['c1']);
    expect(queries).toEqual([
      expectedQuery(
        'bound_explanations',
        ['select'],
        ['in', 'component_result_id', ['c1']],
        ['order', 'component_result_id'],
        ['order', 'event_id'],
        ['order', 'endpoint'],
        ['order', 'side'],
        ['range', 0, 999],
      ),
    ]);
    const none = createMockClient();
    expect(await createResultRepo(none.db).listExplanations([])).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  it('has no way to change or delete a result, an event, or an explanation', () => {
    const repo = createResultRepo(createMockClient().db);
    expect(Object.keys(repo).filter((name) => /update|delete|remove/i.test(name))).toEqual([]);
  });

  it('findByHashes asks for the hashes at the three versions, and for none sends nothing', async () => {
    const found = createMockClient(respond([{ id: 'c1', input_hash: 'h1' }]));
    expect(
      await createResultRepo(found.db).findByHashes(['h1', 'h2'], {
        normalizer_version: 'n',
        compiler_version: 'k',
        solver_version: 's',
      }),
    ).toEqual([{ id: 'c1', input_hash: 'h1' }]);
    expect(found.queries).toEqual([
      expectedQuery(
        'component_results',
        ['select'],
        ['in', 'input_hash', ['h1', 'h2']],
        ['eq', 'normalizer_version', 'n'],
        ['eq', 'compiler_version', 'k'],
        ['eq', 'solver_version', 's'],
        ['order', 'input_hash'],
        ['range', 0, 999],
      ),
    ]);
    const none = createMockClient();
    expect(
      await createResultRepo(none.db).findByHashes([], {
        normalizer_version: 'n',
        compiler_version: 'k',
        solver_version: 's',
      }),
    ).toEqual([]);
    expect(none.queries).toEqual([]);
  });

  describe('write', () => {
    const result = {
      input_hash: 'h1',
      normalizer_version: 'n',
      compiler_version: 'k',
      solver_version: 's',
      point_count: 2,
      edge_count: 1,
      graph_artifact_key: 'graphs/h1/n-k-s.json',
    };
    const unlinked: Omit<ResolvedEvent, 'component_result_id'> = {
      event_id: event.event_id,
      start_window: event.start_window,
      end_window: event.end_window,
      start_bound_kind: event.start_bound_kind,
      end_bound_kind: event.end_bound_kind,
      possible_extent: event.possible_extent,
      definite_core: event.definite_core,
    };
    const chain = { steps: [], ruleIds: [] };
    const explanation = { event_id: 'v1', endpoint: 'start', side: 'lower', chain } as const;

    it('sends the result, its events as numrange text, and its explanations in one call', async () => {
      const { db, queries, rpcs } = createMockClient(respond('c9'));
      expect(await createResultRepo(db).write(result, [unlinked], [explanation])).toBe('c9');
      expect(queries).toEqual([]);
      expect(rpcs).toEqual([
        {
          fn: 'tw_write_component_result',
          args: {
            p_result: {
              result,
              events: [
                {
                  event_id: 'v1',
                  start_window: stored.start_window,
                  end_window: stored.end_window,
                  start_bound_kind: 'bounded',
                  end_bound_kind: 'exact',
                  possible_extent: stored.possible_extent,
                  definite_core: 'empty',
                },
              ],
              explanations: [explanation],
            },
          },
        },
      ]);
    });

    it('reports a refused part as the error of the whole write', async () => {
      const { db } = createMockClient(respondError('23514', 'resolved_events_kinds_match'));
      await expect(createResultRepo(db).write(result, [unlinked], [])).rejects.toMatchObject({
        kind: 'invalid',
        table: 'component_results',
        operation: 'write',
      });
    });

    it('reports a result already stored for the same inputs as a conflict', async () => {
      const { db } = createMockClient(respondError('23505', 'duplicate key value'));
      await expect(createResultRepo(db).write(result, [], [])).rejects.toMatchObject({
        kind: 'conflict',
      });
    });

    it('refuses an event whose window cannot be written, before calling the database', async () => {
      const { db, rpcs } = createMockClient(respond('c9'));
      const bad = { ...unlinked, start_window: window('1', true, '0', true) };
      await expect(createResultRepo(db).write(result, [bad], [])).rejects.toMatchObject({
        kind: 'invalid_data',
      });
      expect(rpcs).toEqual([]);
    });
  });
});
