import { describe, expect, it } from 'vitest';

import type { PublishedRelease } from './public-release';
import { createPublicTimingRepo } from './public-timing';
import { createMockClient, respond } from './testing/mock-client';

const release = { id: 'r-1', number: 1, normalizerVersion: '1' } as PublishedRelease;
const [E1, E2, RESULT] = [1, 2, 3].map(
  (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
) as [string, string, string];

const stored = {
  component_result_id: RESULT,
  event_id: E1,
  start_window: '[100,200)',
  end_window: '(300,)',
  start_bound_kind: 'bounded',
  end_bound_kind: 'lower_only',
  possible_extent: '[100,)',
};
const RELEASE_FILTER = ['eq', 'component_results.release_components.release_id', 'r-1'];

describe('public timing reads', () => {
  it('read resolved events only through the release components of the release', async () => {
    const { db, queries } = createMockClient(respond([stored]));
    const [event] = await createPublicTimingRepo(db).resolved(release, [E1]);
    expect(event).toEqual({
      componentResultId: RESULT,
      eventId: E1,
      start: { lower: '100', lowerInclusive: true, upper: '200', upperInclusive: false },
      end: { lower: '300', lowerInclusive: false, upper: null, upperInclusive: false },
      startKind: 'bounded',
      endKind: 'lower_only',
      possibleExtent: { lower: '100', lowerInclusive: true, upper: null, upperInclusive: false },
    });
    const [query] = queries;
    expect(query?.table).toBe('resolved_events');
    expect(query?.calls[0]?.args[0]).toContain('release_components!inner');
    expect(query?.calls[0]?.args[0]).not.toMatch(/\*|definite_core/);
    expect(query?.calls).toContainEqual({ method: 'eq', args: RELEASE_FILTER.slice(1) });
    expect(query?.calls).toContainEqual({ method: 'in', args: ['event_id', [E1]] });
  });

  it('keep a viewport query off fully unbounded events and to overlapping extents', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createPublicTimingRepo(db).resolved(release, [E1], { from: '10', to: null });
    const calls = queries[0]?.calls ?? [];
    expect(calls).toContainEqual({
      method: 'or',
      args: ['start_bound_kind.neq.unbounded,end_bound_kind.neq.unbounded'],
    });
    expect(calls).toContainEqual({ method: 'overlaps', args: ['possible_extent', '[10,)'] });
  });

  it('ask for the unplaced events as the ones whose two ends are unbounded', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createPublicTimingRepo(db).resolved(release, [E1], 'unplaced');
    const calls = queries[0]?.calls ?? [];
    expect(calls).toContainEqual({ method: 'eq', args: ['start_bound_kind', 'unbounded'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['end_bound_kind', 'unbounded'] });
  });

  it('read a window that is not numrange text as invalid data', async () => {
    const { db } = createMockClient(respond([{ ...stored, start_window: 'nonsense' }]));
    await expect(createPublicTimingRepo(db).resolved(release, [E1])).rejects.toMatchObject({
      kind: 'invalid_data',
    });
  });

  it('read explanations through the release and the result events they belong to', async () => {
    const { db, queries } = createMockClient(
      respond([{ id: 'x1', event_id: E1, endpoint: 'start', side: 'lower', chain: { steps: [] } }]),
    );
    const found = await createPublicTimingRepo(db).explanations(release, [
      { componentResultId: RESULT, eventId: E1 },
    ]);
    expect(found).toEqual([
      { id: 'x1', eventId: E1, endpoint: 'start', side: 'lower', chain: { steps: [] } },
    ]);
    const calls = queries[0]?.calls ?? [];
    expect(calls).toContainEqual({
      method: 'eq',
      args: ['resolved_events.component_results.release_components.release_id', 'r-1'],
    });
    expect(calls).toContainEqual({
      method: 'or',
      args: [`and(component_result_id.eq.${RESULT},event_id.eq.${E1})`],
    });
  });

  it('read the graph keys of results the release links, and no others', async () => {
    const { db, queries } = createMockClient(
      respond([
        {
          component_result_id: RESULT,
          component_results: { graph_artifact_key: 'graphs/h/1.json' },
        },
      ]),
    );
    expect([
      ...(await createPublicTimingRepo(db).graphKeys(release, [RESULT, RESULT, E2])),
    ]).toEqual([[RESULT, 'graphs/h/1.json']]);
    expect(queries[0]?.table).toBe('release_components');
    expect(queries[0]?.calls).toContainEqual({ method: 'eq', args: ['release_id', 'r-1'] });
    expect(queries[0]?.calls).toContainEqual({
      method: 'in',
      args: ['component_result_id', [RESULT, E2]],
    });
  });
});
