import { beforeAll, describe, expect, it } from 'vitest';

import { id } from '@/server/workspace/testing/builders';
import { pathResponseSchema } from '@/shared/model';

import { getPath } from './paths';
import {
  ABU_BAKR,
  ALI,
  BADR,
  HIJRA,
  LIFE_OF_ALI_PATH,
  TWO_ROADS,
  createScenario,
  twoRoads,
  withPath,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const NOT_THERE = id(99);

describe('a reading path', () => {
  it('answers the shape of the public API, with the path of the release', async () => {
    const response = await getPath(scenario.deps, scenario.release, LIFE_OF_ALI_PATH);
    expect(pathResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({
      release: 1,
      id: LIFE_OF_ALI_PATH,
      title: 'The life of Ali',
      summary: 'Ali, from Badr to the Hijra.',
      perspectiveEntityId: ALI,
    });
  });

  it('lists the steps in the author’s order, each by its own id, and says nothing of time in it', async () => {
    const { items } = await getPath(scenario.deps, scenario.release, LIFE_OF_ALI_PATH);
    // The author puts Badr before the Hijra; the order is theirs, not the timeline's.
    expect(items.map((item) => [item.itemId, item.eventId])).toEqual([
      [id(51), BADR],
      [id(52), HIJRA],
    ]);
    expect(items.map((item) => item.event.title)).toEqual(['The Battle of Badr', 'The Hijra']);
  });

  it('carries the resolved timing of each step’s event, the shape every other response uses', async () => {
    const { items } = await getPath(scenario.deps, scenario.release, LIFE_OF_ALI_PATH);
    const hijra = items.find((item) => item.eventId === HIJRA);
    expect(hijra?.event.timing).toMatchObject({
      start: { lower: '100', upper: '100' },
      status: 'exact',
      basis: 'source',
    });
  });

  it('carries each step’s note as published HTML, and each step’s own perspective and end', async () => {
    const response = await getPath(withPath(scenario, twoRoads), scenario.release, TWO_ROADS);
    expect(response.perspectiveEntityId).toBe(ALI);
    expect(
      response.items.map((item) => [item.narrativeHtml, item.perspectiveEntityId, item.endpoint]),
    ).toEqual([
      ['<p dir="auto">He left by night.</p>', null, null],
      [null, null, null],
      [null, null, 'start'],
      [null, ABU_BAKR, null],
      [null, null, 'end'],
    ]);
  });

  it('keeps an event that the path goes through twice as two steps', async () => {
    const { items } = await getPath(withPath(scenario, twoRoads), scenario.release, TWO_ROADS);
    expect(items.filter((item) => item.eventId === HIJRA).map((item) => item.itemId)).toEqual([
      id(71),
      id(74),
    ]);
  });

  it('is not found when the release has no such path', async () => {
    await expect(getPath(scenario.deps, scenario.release, NOT_THERE)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
