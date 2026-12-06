import { beforeAll, describe, expect, it } from 'vitest';

import { contentsResponseSchema, entityResponseSchema } from '@/shared/model';

import { getContents, getEntity } from './entities';
import {
  ABU_BAKR,
  ALI,
  ALI_LIFE,
  BADR,
  BIG,
  CAROL,
  HIJRA,
  PHASE,
  UNKNOWN_A,
  UNKNOWN_B,
  UNKNOWN_C,
  UNKNOWN_D,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const entity = (id: string) => getEntity(scenario.deps, scenario.release, id);
const contents = (id: string, order: 'time' | 'telling', path?: string) =>
  getContents(scenario.deps, scenario.release, id, { order, path });

describe('an entity page', () => {
  it('is the life, its chapters, and every participation as a mark', async () => {
    const response = entityResponseSchema.parse(await entity(ALI));
    expect(response.release).toBe(1);
    expect(response.entity).toMatchObject({
      id: ALI,
      slug: 'ali',
      type: 'person',
      displayName: 'Ali',
      isOngoing: false,
    });
    expect(response.entity.aboutHtml).toBe('<p dir="auto">A cousin of the Prophet.</p>');
    expect(response.lifespan.id).toBe(ALI_LIFE);
    expect(response.phases.map((phase) => phase.id)).toEqual([PHASE]);
    expect(response.tenures).toEqual([]);
    expect(new Set(response.participations.map((mark) => mark.eventId))).toEqual(
      new Set([HIJRA, BADR, PHASE, BIG]),
    );
  });

  it('has no About when the author wrote none', async () => {
    const { entity: abuBakr } = await entity(ABU_BAKR);
    expect(abuBakr.aboutHtml).toBeNull();
  });

  it('is not found for a life this release does not pin', async () => {
    await expect(entity(HIJRA)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the contents of a life in time order', () => {
  it('lists chapters apart from events, and puts an event in a chapter only when the engine entails it', async () => {
    const response = contentsResponseSchema.parse(await contents(ALI, 'time'));
    expect(response.order).toBe('time');
    expect(response.pathId).toBeNull();
    expect(response.chapters.map((chapter) => chapter.id)).toEqual([PHASE]);
    const chapterOf = new Map(response.items.map((item) => [item.id, item.chapterId]));
    // The phase starts no later than Badr and ends no earlier: entailed.
    expect(chapterOf.get(BADR)).toBe(PHASE);
    // The Hijra and the big battle may fall in the phase, but nothing entails it: not a guess.
    expect(chapterOf.get(HIJRA)).toBeNull();
    expect(chapterOf.get(BIG)).toBeNull();
    expect(response.items.map((item) => item.id)).not.toContain(PHASE);
  });

  it('orders events by their earliest bound, the earlier first', async () => {
    const response = await contents(ALI, 'time');
    const ids = response.items.map((item) => item.id);
    expect(ids.indexOf(HIJRA)).toBeLessThan(ids.indexOf(BADR));
    expect(ids.indexOf(BADR)).toBeLessThan(ids.indexOf(BIG));
    expect(response.items.find((item) => item.id === BADR)?.participations).toHaveLength(2);
    // The life itself is the page, not one of its contents.
    expect(ids).not.toContain(ALI_LIFE);
  });

  it('keeps an event with no calendar bound out of the order, in the unplaced list', async () => {
    const response = await contents(CAROL, 'time');
    expect(response.items.map((item) => item.id)).not.toEqual(expect.arrayContaining([UNKNOWN_A]));
    expect(new Set(response.unplaced.map((item) => item.id))).toEqual(
      new Set([UNKNOWN_A, UNKNOWN_B, UNKNOWN_C, UNKNOWN_D]),
    );
    expect(response.unplaced.every((item) => item.chapterId === null)).toBe(true);
  });

  it('is not found for a life this release does not pin', async () => {
    await expect(contents(BADR, 'time')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the contents of a life in the author’s telling', () => {
  it('follows the reading path whose perspective is the life, in the path’s order', async () => {
    const response = contentsResponseSchema.parse(await contents(ALI, 'telling'));
    expect(response.order).toBe('telling');
    expect(response.pathId).not.toBeNull();
    // The path lists Badr before the Hijra, against time order.
    expect(response.items.map((item) => item.id)).toEqual([BADR, HIJRA]);
    expect(response.unplaced).toEqual([]);
  });

  it('is not found when no path of the life’s own exists, or when the named path is not its', async () => {
    await expect(contents(CAROL, 'telling')).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      contents(ALI, 'telling', '00000000-0000-4000-8000-0000000000ff'),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
