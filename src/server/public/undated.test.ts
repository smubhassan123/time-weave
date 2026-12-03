import { beforeAll, describe, expect, it } from 'vitest';

import { beforeRule, entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import type { ParticipationVersion } from '@/shared/model';

import {
  ALI,
  CAROL,
  CAROL_LIFE,
  HIJRA,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  UNKNOWN_D,
  createScenario,
  createScenarioFrom,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';
import { getUndated, undatedEventsOf } from './undated';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const undated = (life: string, from: Scenario = scenario) =>
  getUndated(from.deps, from.release, life);

describe('the undated events of a life', () => {
  it('are the life’s events with no calendar bound, by title, and not the life itself', async () => {
    const { events } = await undatedEventsOf(scenario.deps, scenario.release, CAROL);
    expect(events.map((event) => event.id)).toEqual([UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D]);
    expect(events.map((event) => event.id)).not.toContain(CAROL_LIFE);
    expect((await undatedEventsOf(scenario.deps, scenario.release, ALI)).events).toEqual([]);
  });

  it('draw `A before B` and `A before C` as two branches, B and C on one rank', async () => {
    const carol = await undated(CAROL);
    expect(carol.total).toBe(4);
    expect(carol.alone).toEqual([]);
    expect(carol.branches).toHaveLength(1);
    const [ranks] = carol.branches;
    expect(ranks?.map((rank) => rank.map((node) => node.id))).toEqual([
      [UNKNOWN_A],
      [UNKNOWN_B, UNKNOWN_C],
      [UNKNOWN_D],
    ]);
    // Each says what it follows, so the branches read without the picture. B and C name only A.
    const after = (ranks ?? []).flat().map((node) => [node.id, node.after]);
    expect(after).toEqual([
      [UNKNOWN_A, []],
      [UNKNOWN_B, ['Undated 14']],
      [UNKNOWN_C, ['Undated 14']],
      [UNKNOWN_D, ['Undated 15']],
    ]);
  });

  it('is not found for something that is not a life of the release', async () => {
    await expect(undated(HIJRA)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('undated events tied to nothing', () => {
  const [EVE, EVE_LIFE, FIRST, SECOND, LONE, PHASE] = [8001, 8002, 8003, 8004, 8005, 8006].map(
    id,
  ) as [string, string, string, string, string, string];
  const takesPart = (eventId: string): ParticipationVersion => ({
    entityId: EVE,
    eventId,
    roleKey: 'participant',
    roleLabel: null,
    headline: null,
    narrative: null,
    editorialOrder: 0,
    impliedRulesEnabled: true,
  });
  let world: Scenario;
  beforeAll(async () => {
    world = await createScenarioFrom({
      entities: [{ id: EVE, lifespanEventId: EVE_LIFE, version: entityVersion(EVE, 'Eve') }],
      events: [
        { id: EVE_LIFE, version: eventVersion(EVE_LIFE, 'Life of Eve', 'lifespan') },
        { id: FIRST, version: eventVersion(FIRST, 'First') },
        { id: SECOND, version: eventVersion(SECOND, 'Second') },
        { id: LONE, version: eventVersion(LONE, 'Alone') },
        { id: PHASE, version: eventVersion(PHASE, 'Eve in Medina', 'phase') },
      ],
      participations: [takesPart(FIRST), takesPart(SECOND), takesPart(LONE), takesPart(PHASE)],
      rules: [{ id: id(8010), rule: beforeRule(FIRST, SECOND) }],
    });
  });

  it('sit apart from the branches, and are not drawn as part of any order', async () => {
    const eve = await undated(EVE, world);
    expect(eve.branches.map((ranks) => ranks.map((rank) => rank.map((node) => node.id)))).toEqual([
      [[FIRST], [SECOND]],
    ]);
    // A phase is counted with the rest, but it is not an event to read, so its card has no link.
    expect(eve.alone).toEqual([
      { id: LONE, title: 'Alone', readable: true },
      { id: PHASE, title: 'Eve in Medina', readable: false },
    ]);
    expect(eve.total).toBe(4);
  });
});
