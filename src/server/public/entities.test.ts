import { beforeAll, describe, expect, it } from 'vitest';

import { endpointDateAt, instant, occurrenceDateAt, span } from '@/server/release/testing/rules';
import { beforeRule, entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import { fixtures } from '@/shared/fixtures';
import { contentsResponseSchema, entityResponseSchema } from '@/shared/model';
import type { ParticipationVersion } from '@/shared/model';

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
  containmentRule,
  createScenario,
  createScenarioFrom,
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

  it('carries the avatar key the author chose, and none for a life without a choice', async () => {
    const { entity: ali } = entityResponseSchema.parse(await entity(ALI));
    expect(ali.avatarKey).toBeNull();

    const uhud = fixtures.find((candidate) => candidate.id === 'worked-uhud');
    if (uhud === undefined) {
      throw new Error('no fixture worked-uhud');
    }
    const { input } = uhud;
    const [first, ...rest] = input.entities;
    if (first === undefined) {
      throw new Error('the fixture has no entities');
    }
    const chosen = await createScenarioFrom({
      ...input,
      entities: [
        {
          ...first,
          version: { ...first.version, honorificKey: 'companion', avatarKey: 'star-ten' },
        },
        ...rest,
      ],
    });
    const released = entityResponseSchema.parse(
      await getEntity(chosen.deps, chosen.release, first.id),
    );
    expect(released.entity).toMatchObject({ honorificKey: 'companion', avatarKey: 'star-ten' });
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

describe('the order of a life’s events in time', () => {
  // Ids run against creation: the first event created has the highest id.
  const [EVE, EVE_LIFE, A, B, C, D, L1, L2] = [8101, 8102, 9008, 9007, 9006, 9005, 9004, 9003].map(
    id,
  ) as [string, string, string, string, string, string, string, string];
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
  const titled = (eventId: string, title: string) => ({
    id: eventId,
    version: eventVersion(eventId, title),
  });
  let world: Scenario;
  beforeAll(async () => {
    world = await createScenarioFrom({
      entities: [{ id: EVE, lifespanEventId: EVE_LIFE, version: entityVersion(EVE, 'Eve') }],
      // The order of this list is the order the events were created in.
      events: [
        { id: EVE_LIFE, version: eventVersion(EVE_LIFE, 'Life of Eve', 'lifespan') },
        titled(A, 'A'),
        titled(B, 'B'),
        titled(C, 'C'),
        titled(D, 'D'),
        titled(L1, 'Wide'),
        titled(L2, 'Narrow'),
      ],
      participations: [A, B, C, D, L1, L2].map(takesPart),
      rules: [
        // The life is all that bounds A to D: they tie on both bounds.
        {
          id: id(8110),
          rule: endpointDateAt({ eventId: EVE_LIFE, endpoint: 'start' }, instant('570')),
        },
        {
          id: id(8111),
          rule: endpointDateAt({ eventId: EVE_LIFE, endpoint: 'end' }, instant('630')),
        },
        // D was created after B, but the rules put it first.
        { id: id(8112), rule: beforeRule(D, B) },
        // These two start together; one ends sooner.
        { id: id(8113), rule: occurrenceDateAt(L1, span('580', '620')) },
        { id: id(8114), rule: occurrenceDateAt(L2, span('580', '600')) },
      ],
    });
  });
  const ids = async (from: Scenario = world) =>
    (await getContents(from.deps, from.release, EVE, { order: 'time', path: undefined })).items.map(
      (item) => item.id,
    );

  it('puts events tied on the earliest date in order of the latest date', async () => {
    const order = await ids();
    expect(order.indexOf(L2)).toBeLessThan(order.indexOf(L1));
  });

  it('follows an entailed before and after among events the dates cannot tell apart, even against creation', async () => {
    const order = await ids();
    expect(order.indexOf(D)).toBeLessThan(order.indexOf(B));
  });

  it('then keeps the order the events were created in, whatever their ids', async () => {
    // A, C and B (but for the rule) were created in that order, and their ids run the other way.
    expect(await ids()).toEqual([A, C, D, B, L2, L1]);
  });

  it('settles on the id only between events created at the same instant', async () => {
    const { content } = world.deps.repos;
    const instantly = {
      ...world.deps,
      repos: {
        ...world.deps.repos,
        content: {
          ...content,
          eventCreation: (eventIds: readonly string[]) =>
            Promise.resolve(
              new Map(eventIds.map((eventId) => [eventId, '2026-12-01T10:00:00+00:00'])),
            ),
        },
      },
    };
    const order = (
      await getContents(instantly, world.release, EVE, { order: 'time', path: undefined })
    ).items.map((item) => item.id);
    expect(order).toEqual([D, C, B, A, L2, L1]);
  });
});

describe('the periods of history in the contents of a life', () => {
  const [EVE, EVE_LIFE, MECCAN, EARLY, MEDINAN, ENTAILED, BY_DATE, NESTED, OVERLAPS, UNDATED] = [
    8201, 8202, 8210, 8211, 8212, 8220, 8221, 8222, 8223, 8224,
  ].map(id) as [string, string, string, string, string, string, string, string, string, string];
  const [INSIDE_ONE, ACROSS_TWO, IN_NONE] = [8230, 8231, 8232].map(id) as [string, string, string];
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
  const titled = (eventId: string, title: string, displayClass?: 'period' | 'phase') => ({
    id: eventId,
    version: eventVersion(eventId, title, displayClass),
  });
  const between = (eventId: string, from: string, to: string) => [
    endpointDateAt({ eventId, endpoint: 'start' }, instant(from)),
    endpointDateAt({ eventId, endpoint: 'end' }, instant(to)),
  ];
  let world: Scenario;
  beforeAll(async () => {
    world = await createScenarioFrom({
      entities: [{ id: EVE, lifespanEventId: EVE_LIFE, version: entityVersion(EVE, 'Eve') }],
      events: [
        { id: EVE_LIFE, version: eventVersion(EVE_LIFE, 'Life of Eve', 'lifespan') },
        titled(MECCAN, 'The Meccan period', 'period'),
        titled(EARLY, 'The early Meccan years', 'period'),
        titled(MEDINAN, 'The Medinan period', 'period'),
        titled(ENTAILED, 'Entailed inside'),
        titled(BY_DATE, 'Dated inside'),
        titled(NESTED, 'Inside the nested period'),
        titled(OVERLAPS, 'Overlaps two periods'),
        titled(UNDATED, 'No date'),
        titled(INSIDE_ONE, 'Eve in Mecca', 'phase'),
        titled(ACROSS_TWO, 'Eve on the road', 'phase'),
        titled(IN_NONE, 'Eve at home', 'phase'),
      ],
      // Eve takes part in a period too: it is a heading, not one of her events.
      participations: [
        MEDINAN,
        ENTAILED,
        BY_DATE,
        NESTED,
        OVERLAPS,
        UNDATED,
        INSIDE_ONE,
        ACROSS_TWO,
        IN_NONE,
      ].map(takesPart),
      rules: [
        ...between(MECCAN, '500', '600'),
        ...between(EARLY, '520', '560'),
        ...between(MEDINAN, '600', '700'),
        // Nothing dates it but the rule that puts it inside the Meccan period.
        containmentRule(ENTAILED, MECCAN),
        occurrenceDateAt(BY_DATE, span('570', '580')),
        occurrenceDateAt(NESTED, span('530', '540')),
        // It may fall in either period, so in neither for sure.
        occurrenceDateAt(OVERLAPS, span('590', '610')),
        ...between(INSIDE_ONE, '570', '590'),
        ...between(ACROSS_TWO, '580', '620'),
        ...between(IN_NONE, '800', '900'),
      ].map((rule, index) => ({ id: id(8240 + index), rule })),
    });
  });
  const read = async (order: 'time' | 'telling' = 'time') =>
    contentsResponseSchema.parse(
      await getContents(world.deps, world.release, EVE, { order, path: undefined }),
    );

  it('lists the placed periods in time order, innermost or not', async () => {
    expect((await read()).periods.map((period) => period.id)).toEqual([MECCAN, EARLY, MEDINAN]);
  });

  it('names the period an event is entailed to be inside', async () => {
    const { items } = await read();
    expect(items.find((item) => item.id === ENTAILED)?.periodId).toBe(MECCAN);
  });

  it('names the period whose window holds the whole window of an event', async () => {
    const { items } = await read();
    expect(items.find((item) => item.id === BY_DATE)?.periodId).toBe(MECCAN);
  });

  it('names the innermost of the periods that hold an event', async () => {
    const { items } = await read();
    expect(items.find((item) => item.id === NESTED)?.periodId).toBe(EARLY);
  });

  it('names no period for an event that only overlaps one, or has no date', async () => {
    const { items, unplaced } = await read();
    expect(items.find((item) => item.id === OVERLAPS)?.periodId).toBeNull();
    expect(unplaced.map((item) => [item.id, item.periodId])).toEqual([[UNDATED, null]]);
  });

  it('keeps a period out of the events it lists, as a chapter is', async () => {
    const { items, unplaced } = await read();
    expect([...items, ...unplaced].map((item) => item.id)).not.toEqual(
      expect.arrayContaining([MEDINAN]),
    );
  });

  it('gives a chapter the periods it is inside, or certainly shares time with, in time order', async () => {
    const { chapters } = await read();
    const periodsOf = new Map(chapters.map((chapter) => [chapter.id, chapter.periodIds]));
    expect(periodsOf.get(INSIDE_ONE)).toEqual([MECCAN]);
    expect(periodsOf.get(ACROSS_TWO)).toEqual([MECCAN, MEDINAN]);
    expect(periodsOf.get(IN_NONE)).toEqual([]);
  });
});
