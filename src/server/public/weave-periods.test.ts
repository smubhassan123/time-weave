import { describe, expect, it } from 'vitest';

import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { readYear } from '@/shared/calendar';
import type { NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { readReleaseTimeline } from './release-timeline';
import {
  PERIOD_PEOPLE,
  busiestIn,
  getWeavePeriods,
  parentsOf,
  periodNeighbours,
} from './weave-periods';
import type { WeavePeriod } from './weave-periods';

/** The window a CE year (or years, `from` to `to`) spans, as the release stores one. */
function years(from: number, to: number = from): NumrangeBounds {
  const first = readYear(`${String(from)} CE`, 'ce')?.window;
  const last = readYear(`${String(to)} CE`, 'ce')?.window;
  if (first === undefined || last === undefined) {
    throw new Error('not a year');
  }
  return {
    lower: first.lower,
    lowerInclusive: first.lowerInclusive,
    upper: last.upper,
    upperInclusive: last.upperInclusive,
  };
}

const OPEN: NumrangeBounds = {
  lower: null,
  lowerInclusive: false,
  upper: null,
  upperInclusive: false,
};

/** A resolved event whose window is `extent`; `OPEN` has no calendar bound at all. */
function resolved(eventId: string, extent: NumrangeBounds): PublicResolvedEvent {
  const kind = (bound: string | null) => (bound === null ? 'unbounded' : 'bounded');
  return {
    componentResultId: 'c',
    eventId,
    start: extent,
    end: extent,
    startKind: kind(extent.lower),
    endKind: kind(extent.upper),
    possibleExtent: extent,
  };
}

const person = (id: string, name: string) => ({
  id,
  entity_type: 'person',
  version: { display_name: name },
});
const people = [
  person('m', 'Muhammad'),
  person('a', 'Abū Bakr'),
  person('u', 'ʿUmar'),
  person('z', 'Zayd'),
  person('x', 'Xavier'),
];
const group = { id: 'q', entity_type: 'group', version: { display_name: 'Quraysh' } };

/** A release with these periods, events (all of display class `event`) and who took part in each. */
function read({
  periods,
  events,
  taking,
}: {
  periods: Record<string, [string, NumrangeBounds]>;
  events: Record<string, NumrangeBounds>;
  taking: Record<string, readonly string[]>;
}) {
  const asked: { participants?: readonly string[] } = {};
  const deps = {
    repos: {
      content: {
        eventIdsOfClass: (_: unknown, displayClass: string) =>
          Promise.resolve(Object.keys(displayClass === 'period' ? periods : events)),
        releasedEntities: () => Promise.resolve([...people, group]),
        eventSummaries: (_: unknown, ids: readonly string[]) =>
          Promise.resolve(
            ids.map((event_id) => ({
              event_id,
              title: periods[event_id]?.[0] ?? `Event ${event_id}`,
            })),
          ),
        participations: (_: unknown, ids: readonly string[]) => {
          asked.participants = ids;
          return Promise.resolve(
            Object.entries(taking).flatMap(([event_id, who]) =>
              who.filter((id) => ids.includes(id)).map((entity_id) => ({ entity_id, event_id })),
            ),
          );
        },
      },
      timing: {
        resolved: (_: unknown, ids: readonly string[]) =>
          Promise.resolve(ids.map((id) => resolved(id, periods[id]?.[1] ?? events[id] ?? OPEN))),
      },
    },
  } as unknown as PublicDeps;
  const release = { number: 4 } as PublishedRelease;
  return readReleaseTimeline(deps, release).then(async (timeline) => ({
    ...(await getWeavePeriods(deps, release, timeline)),
    timeline,
    asked,
  }));
}

describe('the periods of a release', () => {
  const periods = {
    meccan: ['Meccan period', years(610, 622)],
    before: ['Before prophethood', years(570, 609)],
  } satisfies Record<string, [string, NumrangeBounds]>;

  it('lists each period with its name, extent and years, in time order', async () => {
    const result = await read({ periods, events: {}, taking: {} });
    expect(result.release).toBe(4);
    expect(result.periods.map((period) => period.name)).toEqual([
      'Before prophethood',
      'Meccan period',
    ]);
    expect(result.periods[0]).toMatchObject({
      id: 'before',
      extent: years(570, 609),
      years: { ce: '570–609 CE' },
      events: 0,
      busiest: [],
    });
  });

  it('counts the events whose whole window lies inside the period, and no others', async () => {
    const result = await read({
      periods: { meccan: periods.meccan },
      events: {
        inside: years(615),
        // The window may start before the period: it only overlaps it.
        overlapStart: years(608, 612),
        overlapEnd: years(620, 625),
        outside: years(700),
        edge: years(610, 622),
        // No calendar bound at all: placed by its order only, so never inside.
        undated: OPEN,
      },
      taking: {},
    });
    expect(result.periods[0]?.events).toBe(2);
  });

  it('does not count an event with an open side in a period that is closed', async () => {
    const result = await read({
      periods: { meccan: periods.meccan },
      events: {
        after: {
          lower: years(615).lower,
          lowerInclusive: true,
          upper: null,
          upperInclusive: false,
        },
      },
      taking: {},
    });
    expect(result.periods[0]?.events).toBe(0);
  });

  it('leaves out a period with no calendar bound, and keeps one with a single bound, without years', async () => {
    const result = await read({
      periods: {
        none: ['Nameless age', OPEN],
        since: [
          'Caliphate',
          { lower: years(632).lower, lowerInclusive: true, upper: null, upperInclusive: false },
        ],
      },
      events: { late: years(800), early: years(600) },
      taking: {},
    });
    expect(result.periods.map((period) => period.name)).toEqual(['Caliphate']);
    expect(result.periods[0]).toMatchObject({ years: null, events: 1 });
    expect(result.periods[0]?.extent.upper).toBeNull();
  });

  it('lists the busiest people of the period: people only, at most three, most events first', async () => {
    const result = await read({
      periods: { meccan: periods.meccan },
      events: { e1: years(611), e2: years(612), e3: years(613), e4: years(614), e5: years(700) },
      taking: {
        e1: ['m', 'a', 'u', 'z', 'q'],
        e2: ['m', 'a', 'u', 'q'],
        e3: ['m', 'a', 'q'],
        e4: ['m', 'q', 'x'],
        // After the period: counts for nobody.
        e5: ['x', 'x', 'x'],
      },
    });
    const busiest = result.periods[0]?.busiest;
    expect(PERIOD_PEOPLE).toBe(3);
    expect(busiest).toEqual([
      { id: 'm', name: 'Muhammad', events: 4 },
      { id: 'a', name: 'Abū Bakr', events: 3 },
      { id: 'u', name: 'ʿUmar', events: 2 },
    ]);
    // The group is neither listed nor asked for.
    expect(busiest?.some((one) => one.id === 'q')).toBe(false);
    expect(result.asked.participants).toEqual(people.map((one) => one.id));
  });

  it('counts an event once for a person with two parts in it, and breaks a tie by name', async () => {
    const result = await read({
      periods: { meccan: periods.meccan },
      events: { e1: years(611), e2: years(612) },
      taking: { e1: ['u', 'u', 'a'], e2: ['a'] },
    });
    expect(result.periods[0]?.busiest).toEqual([
      { id: 'a', name: 'Abū Bakr', events: 2 },
      { id: 'u', name: 'ʿUmar', events: 1 },
    ]);
    const tied = await read({
      periods: { meccan: periods.meccan },
      events: { e1: years(611) },
      taking: { e1: ['z', 'u', 'a'] },
    });
    expect(tied.periods[0]?.busiest.map((one) => one.name)).toEqual(['Abū Bakr', 'Zayd', 'ʿUmar']);
  });
});

describe('busiestIn, the one count of a period and of years', () => {
  const periods = { meccan: ['Meccan period', years(610, 622)] } satisfies Record<
    string,
    [string, NumrangeBounds]
  >;
  const events = {
    e1: years(611),
    e2: years(612),
    e3: years(615, 616),
    e4: years(700),
    e5: years(600, 615),
  };
  const taking = {
    e1: ['m', 'a', 'u', 'z', 'q'],
    e2: ['m', 'a', 'u', 'q'],
    e3: ['m', 'a', 'q'],
    e4: ['m', 'x', 'x'],
    e5: ['z', 'z'],
  };

  it('counts a window of years the way it counts a period, from the release timeline', async () => {
    const result = await read({ periods, events, taking });
    // The period's own numbers are busiestIn of its extent over what was held.
    expect(busiestIn(periods.meccan[1], result.timeline)).toEqual({
      events: result.periods[0]?.events,
      busiest: result.periods[0]?.busiest,
    });
    // Years of the same window count the same.
    expect(busiestIn(years(610, 622), result.timeline)).toEqual({
      events: 3,
      busiest: [
        { id: 'a', name: 'Abū Bakr', events: 3 },
        { id: 'm', name: 'Muhammad', events: 3 },
        { id: 'u', name: 'ʿUmar', events: 2 },
      ],
    });
    // A narrower window holds fewer events: only e1 is inside 611, and its people tie, so the first three by name.
    expect(busiestIn(years(611), result.timeline)).toEqual({
      events: 1,
      busiest: [
        { id: 'a', name: 'Abū Bakr', events: 1 },
        { id: 'm', name: 'Muhammad', events: 1 },
        { id: 'z', name: 'Zayd', events: 1 },
      ],
    });
  });

  it('holds everything on an open side, and nothing for a window with no event inside', async () => {
    const result = await read({ periods, events, taking });
    const from = { ...years(700), upper: null };
    expect(busiestIn(from, result.timeline)).toEqual({
      events: 1,
      busiest: [
        { id: 'm', name: 'Muhammad', events: 1 },
        { id: 'x', name: 'Xavier', events: 1 },
      ],
    });
    const upTo = { ...years(611), lower: null, lowerInclusive: false };
    expect(busiestIn(upTo, result.timeline).events).toBe(1);
    expect(busiestIn(years(400), result.timeline)).toEqual({ events: 0, busiest: [] });
  });

  it('holds only placed events, people and no groups, and gives the periods the same results as before', async () => {
    const result = await read({
      periods,
      events: { ...events, undated: OPEN },
      taking: { ...taking, undated: ['m', 'm'] },
    });
    expect(result.timeline.events.map((event) => event.id).sort()).toEqual(
      ['e1', 'e2', 'e3', 'e4', 'e5'].sort(),
    );
    expect(result.timeline.events.flatMap((event) => event.people)).not.toContain('q');
    expect(result.timeline.names).toEqual({
      m: 'Muhammad',
      a: 'Abū Bakr',
      u: 'ʿUmar',
      z: 'Zayd',
      x: 'Xavier',
    });
    expect(result.periods[0]).toMatchObject({
      events: 3,
      busiest: [
        { id: 'a', name: 'Abū Bakr', events: 3 },
        { id: 'm', name: 'Muhammad', events: 3 },
        { id: 'u', name: 'ʿUmar', events: 2 },
      ],
    });
  });
});

describe('the parent of a period', () => {
  const since = (from: number): NumrangeBounds => ({
    lower: years(from).lower,
    lowerInclusive: true,
    upper: null,
    upperInclusive: false,
  });
  const parents = (extents: Record<string, NumrangeBounds>) =>
    parentsOf(Object.entries(extents).map(([id, extent]) => ({ id, extent })));

  it('is the period it lies inside, and none for a top-level period', () => {
    expect(
      parents({ before: years(570, 609), meccan: years(610, 622), grief: years(619) }),
    ).toEqual([null, null, 'meccan']);
  });

  it('is the innermost of the periods it lies inside', () => {
    expect(parents({ all: years(570, 632), meccan: years(610, 622), grief: years(619) })).toEqual([
      null,
      'all',
      'meccan',
    ]);
  });

  it('puts the earlier of two periods with the same extent above the later, never both ways', () => {
    expect(parents({ first: years(610, 622), second: years(610, 622), grief: years(619) })).toEqual(
      [null, 'first', 'second'],
    );
  });

  it('is never a period open on a side, which nests nothing, and a period open on a side has none', () => {
    expect(parents({ meccan: years(610, 622), caliphate: since(632), late: years(700) })).toEqual([
      null,
      null,
      null,
    ]);
    expect(parents({ caliphate: since(632), umar: years(634, 644) })).toEqual([null, null]);
  });

  it('is set on each period of a release', async () => {
    const result = await read({
      periods: {
        meccan: ['Meccan period', years(610, 622)],
        grief: ['Year of grief', years(619)],
      },
      events: {},
      taking: {},
    });
    expect(result.periods.map((period) => period.parent)).toEqual([null, 'meccan']);
  });
});

describe('the periods either side of a period', () => {
  const at = (id: string, parent: string | null = null): WeavePeriod => ({
    id,
    name: id,
    extent: years(600),
    years: null,
    parent,
    events: 0,
    busiest: [],
  });
  // Time order: before, meccan, (grief inside meccan, then hijra inside meccan), medinan, caliphate.
  const list = [
    at('before'),
    at('meccan'),
    at('grief', 'meccan'),
    at('hijra', 'meccan'),
    at('medinan'),
    at('caliphate'),
  ];
  const beside = (id: string) => {
    const period = list.find((one) => one.id === id);
    if (period === undefined) {
      throw new Error(`no period ${id}`);
    }
    const { previous, next } = periodNeighbours(period, list);
    return [previous?.id ?? null, next?.id ?? null];
  };

  it("skips a nested period for its parent's neighbours", () => {
    expect(beside('meccan')).toEqual(['before', 'medinan']);
    expect(beside('medinan')).toEqual(['meccan', 'caliphate']);
  });

  it("takes a nested period's siblings, and none beyond the parent", () => {
    expect(beside('grief')).toEqual([null, 'hijra']);
    expect(beside('hijra')).toEqual(['grief', null]);
  });

  it('has no neighbour at the ends of the top-level periods', () => {
    expect(beside('before')).toEqual([null, 'meccan']);
    expect(beside('caliphate')).toEqual(['medinan', null]);
  });
});
