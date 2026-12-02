import { beforeAll, describe, expect, it } from 'vitest';

import { unplacedResponseSchema } from '@/shared/model';

import {
  ALI,
  CAROL,
  CAROL_LIFE,
  DAVE,
  DAVE_LIFE,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  UNKNOWN_D,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';
import { getUnplaced } from './unplaced';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const unplaced = async (entities: string[]) =>
  unplacedResponseSchema.parse(await getUnplaced(scenario.deps, scenario.release, entities));

describe('the unplaced events of a selection', () => {
  it('are the events with no calendar bound, and the life itself, in the group that solved them', async () => {
    const response = await unplaced([CAROL]);
    expect(response.release).toBe(1);
    // Carol's parts imply her life contains them, so one component holds all five.
    expect(response.groups).toHaveLength(1);
    expect(response.groups[0]?.events.map((event) => event.id).sort()).toEqual(
      [CAROL_LIFE, UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D].sort(),
    );
  });

  it('draws a group as a branching order, reduced to the edges nothing else implies', async () => {
    const [group] = (await unplaced([CAROL])).groups;
    const edges = (group?.order ?? []).map((edge) => [edge.before, edge.after]);
    expect(edges).toHaveLength(5);
    expect(edges).toEqual(
      expect.arrayContaining([
        [UNKNOWN_A, UNKNOWN_B],
        [UNKNOWN_A, UNKNOWN_C],
        [UNKNOWN_B, UNKNOWN_D],
        [CAROL_LIFE, UNKNOWN_B],
        [CAROL_LIFE, UNKNOWN_C],
      ]),
    );
    // A before D follows from A before B before D, so it is not an edge; B and C are unordered.
    expect(edges).not.toContainEqual([UNKNOWN_A, UNKNOWN_D]);
    expect(edges).not.toContainEqual([CAROL_LIFE, UNKNOWN_D]);
    expect(edges).not.toContainEqual([UNKNOWN_B, UNKNOWN_C]);
    expect(edges).not.toContainEqual([UNKNOWN_C, UNKNOWN_B]);
  });

  it('are the lifespan of a life that is still going on, alone and unordered', async () => {
    const { groups } = await unplaced([DAVE]);
    expect(groups.map((group) => group.events.map((event) => event.id))).toEqual([[DAVE_LIFE]]);
    expect(groups[0]?.order).toEqual([]);
  });

  it('are none for a life whose events are all dated', async () => {
    expect((await unplaced([ALI])).groups).toEqual([]);
  });

  it('are not found for a life this release does not pin', async () => {
    await expect(unplaced([UNKNOWN_A])).rejects.toMatchObject({ code: 'not_found' });
  });
});
