import { beforeAll, describe, expect, it, vi } from 'vitest';

import { ALI_LIFE, BADR, HIJRA, createScenario } from '@/server/public/testing/memory-public';
import * as results from '@/server/release/results';
import { previewRelease } from '@/server/repo/public-release';
import { id } from '@/server/workspace/testing/builders';

import { readyPlanOf } from './testing/preview-scenario';
import { createPreviewTiming } from './timing';

const RELEASE = previewRelease();
type Plan = Awaited<ReturnType<typeof readyPlanOf>>;
let plan: Plan;
beforeAll(async () => {
  plan = await readyPlanOf(await createScenario());
});

describe('the timing of the preview', () => {
  it('reads nothing of a group until an event of it is asked for', async () => {
    const rowsOf = vi.spyOn(results, 'rowsOf');
    const graphOf = vi.spyOn(results, 'graphOf');
    try {
      const { timing } = createPreviewTiming(plan);
      expect(rowsOf).not.toHaveBeenCalled();
      const [first] = await timing.resolved(RELEASE, [HIJRA]);
      expect(first?.eventId).toBe(HIJRA);
      const turned = rowsOf.mock.calls.length;
      expect(turned).toBe(1);
      await timing.resolved(RELEASE, [HIJRA]);
      expect(rowsOf).toHaveBeenCalledTimes(turned);
      expect(graphOf).not.toHaveBeenCalled();
    } finally {
      rowsOf.mockRestore();
      graphOf.mockRestore();
    }
  });

  it('answers the events the plan solved once each, in event id order, and no others', async () => {
    const { timing } = createPreviewTiming(plan);
    const found = await timing.resolved(RELEASE, [BADR, HIJRA, BADR, id(900)]);
    expect(found.map((event) => event.eventId)).toEqual([BADR, HIJRA].sort());
    expect(found[0]?.componentResultId).toMatch(/^preview-result-\d+$/);
  });

  it('keeps only the unplaced events, or the placed ones overlapping a span', async () => {
    const { timing } = createPreviewTiming(plan);
    const all = await timing.resolved(RELEASE, [HIJRA, BADR]);
    const unplaced = await timing.resolved(RELEASE, [HIJRA, BADR], 'unplaced');
    const placed = await timing.resolved(RELEASE, [HIJRA, BADR], { from: '-100000', to: '100000' });
    expect(unplaced.length + placed.length).toBe(all.length);
    expect(
      await timing.resolved(RELEASE, [HIJRA, BADR], { from: '-100000001', to: '-100000000' }),
    ).toEqual([]);
  });

  it('explains a bound with a synthetic id that is a uuid, for the group the event is in', async () => {
    const { timing } = createPreviewTiming(plan);
    const [event] = await timing.resolved(RELEASE, [BADR]);
    expect(event).toBeDefined();
    const explained = await timing.explanations(RELEASE, [
      { componentResultId: event?.componentResultId ?? '', eventId: BADR },
      { componentResultId: 'result-from-elsewhere', eventId: BADR },
    ]);
    expect(explained.length).toBeGreaterThan(0);
    for (const explanation of explained) {
      expect(explanation.eventId).toBe(BADR);
      expect(explanation.id).toMatch(/^[0-9a-f-]{36}$/);
    }
    expect(new Set(explained.map(({ id: explanationId }) => explanationId)).size).toBe(
      explained.length,
    );
  });

  it('gives a group a graph key, and a graph only for a key it gave', async () => {
    const { timing, artifacts } = createPreviewTiming(plan);
    const [event] = await timing.resolved(RELEASE, [ALI_LIFE]);
    const ids = [event?.componentResultId ?? '', 'preview-result-99999', 'elsewhere'];
    const keys = await timing.graphKeys(RELEASE, ids);
    expect([...keys.keys()]).toEqual([ids[0]]);
    const key = keys.get(ids[0] ?? '') ?? '';
    expect(await artifacts.getJson(key)).toBe(await artifacts.getJson(key));
    await expect(artifacts.getJson('preview-graph-99999')).rejects.toThrow(/no graph/);
    await expect(artifacts.getJson('other')).rejects.toThrow(/no graph/);
  });
});
