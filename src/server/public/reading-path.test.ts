import { beforeAll, describe, expect, it } from 'vitest';

import { id } from '@/server/workspace/testing/builders';

import { getReadingPath } from './reading-path';
import {
  ABU_BAKR,
  ALI,
  HIJRA,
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

const read = () => getReadingPath(withPath(scenario, twoRoads), scenario.release, TWO_ROADS);

describe('the steps of a reading path being read', () => {
  it('are named by their item ids, in the author’s order, with the path’s title and summary', async () => {
    const path = await read();
    expect(path).toMatchObject({
      release: 1,
      id: TWO_ROADS,
      title: 'Two roads',
      summary: 'The way out, and the first battle.',
    });
    expect(path.steps.map((step) => step.id)).toEqual([id(71), id(72), id(73), id(74), id(75)]);
    expect(path.steps.every((step) => step.chapterId === null)).toBe(true);
  });

  it('are read through the step’s own perspective, else the path’s', async () => {
    const { steps } = await read();
    expect(steps.map((step) => step.perspective)).toEqual([ALI, ALI, ALI, ABU_BAKR, ALI]);
  });

  it('are read as no one in particular when neither the step nor the path has one', async () => {
    const path = { ...twoRoads, perspective_entity_id: null };
    const { steps } = await getReadingPath(withPath(scenario, path), scenario.release, TWO_ROADS);
    expect(steps.map((step) => step.perspective)).toEqual([null, null, null, ABU_BAKR, null]);
  });

  it('keep the note of the step, and the event and end it opens', async () => {
    const [first, , birth] = (await read()).steps;
    expect(first).toMatchObject({
      eventId: HIJRA,
      endpoint: null,
      noteHtml: '<p dir="auto">He left by night.</p>',
    });
    expect(birth).toMatchObject({ endpoint: 'start', noteHtml: null });
  });

  it('title the end of a life by the life, and any other step by its event', async () => {
    const { steps } = await read();
    expect(steps.map((step) => step.title)).toEqual([
      'The Hijra',
      'The Battle of Badr',
      'Birth of Ali',
      'The Hijra',
      'Death of Abu Bakr',
    ]);
  });

  it('are dated by the event, or by the one end the step is at, and left undated when there is no date', async () => {
    const { steps } = await read();
    const [hijra, , birth, , death] = steps;
    expect(hijra?.years).not.toBeNull();
    // Nobody dated the lives, so the ends of them have no years: nothing is made up.
    expect(birth?.years).toBeNull();
    expect(death?.years).toBeNull();
  });
});
