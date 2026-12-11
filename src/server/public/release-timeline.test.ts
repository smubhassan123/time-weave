import { describe, expect, it } from 'vitest';

import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { readYear } from '@/shared/calendar';
import type { NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { eventsIn, readReleaseTimeline } from './release-timeline';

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

/** A release whose events of each display class are the ones given, in this order. */
function read(events: Record<string, NumrangeBounds>, taking: Record<string, string[]>) {
  const asked: { classes: string[]; resolved: number } = { classes: [], resolved: 0 };
  const deps = {
    repos: {
      content: {
        eventIdsOfClass: (_: unknown, displayClass: string) => {
          asked.classes.push(displayClass);
          return Promise.resolve(displayClass === 'event' ? Object.keys(events) : ['period']);
        },
        releasedEntities: () =>
          Promise.resolve([
            { id: 'm', entity_type: 'person', version: { display_name: 'Muhammad' } },
            {
              id: 'a',
              entity_type: 'person',
              version: { display_name: 'Abū Bakr', honorific_key: 'companion' },
            },
            { id: 'q', entity_type: 'group', version: { display_name: 'Quraysh' } },
          ]),
        eventSummaries: (_: unknown, ids: readonly string[]) =>
          Promise.resolve(
            ids.filter((id) => id !== 'untitled').map((id) => ({ event_id: id, title: `T ${id}` })),
          ),
        participations: (_: unknown, ids: readonly string[]) =>
          Promise.resolve(
            Object.entries(taking).flatMap(([event_id, who]) =>
              who.filter((id) => ids.includes(id)).map((entity_id) => ({ entity_id, event_id })),
            ),
          ),
      },
      timing: {
        resolved: (_: unknown, ids: readonly string[]) => {
          asked.resolved += 1;
          return Promise.resolve(ids.map((id) => resolved(id, events[id] ?? OPEN)));
        },
      },
    },
  } as unknown as PublicDeps;
  return readReleaseTimeline(deps, { number: 4 } as PublishedRelease).then((timeline) => ({
    timeline,
    asked,
  }));
}

describe('the timeline of a release', () => {
  it('keeps only placed events of class event, in time order, with their title, extent and people', async () => {
    const { timeline, asked } = await read(
      {
        late: years(700),
        early: years(600),
        undated: OPEN,
        untitled: years(650),
        mid: years(610, 612),
      },
      { late: ['m'], early: ['a', 'q', 'a'], mid: ['m', 'a'], undated: ['m'] },
    );
    expect(timeline.release).toBe(4);
    expect(timeline.events.map((event) => event.id)).toEqual(['early', 'mid', 'late']);
    expect(timeline.events[0]).toEqual({
      id: 'early',
      title: 'T early',
      extent: years(600),
      people: ['a'],
    });
    expect(timeline.events[1]?.people).toEqual(['m', 'a']);
    expect(timeline.names).toEqual({ m: 'Muhammad', a: 'Abū Bakr' });
    expect(timeline.honorifics).toEqual({ a: 'companion' });
    // The resolved events of the release are read once, for the events (never the periods).
    expect(asked.classes).toEqual(['event']);
    expect(asked.resolved).toBe(1);
  });
});

describe('the events of a window', () => {
  const events = {
    inside: years(615),
    edge: years(610, 622),
    startsBefore: years(608, 612),
    endsAfter: years(620, 625),
    outside: years(700),
    after: { ...years(615), upper: null },
  };
  const timeline = {
    events: Object.keys(events).map((id) => ({
      id,
      title: id,
      extent: events[id as keyof typeof events],
      people: [],
    })),
  };

  it('splits those that lie inside (certain) from those that only overlap (maybe), each in the timeline’s order', () => {
    const { certain, maybe } = eventsIn(years(610, 622), timeline);
    expect(certain.map((event) => event.id)).toEqual(['inside', 'edge']);
    expect(maybe.map((event) => event.id)).toEqual(['startsBefore', 'endsAfter', 'after']);
  });

  it('holds everything on an open side', () => {
    const upTo = { ...years(615), lower: null, lowerInclusive: false };
    expect(eventsIn(upTo, timeline).certain.map((event) => event.id)).toEqual([
      'inside',
      'startsBefore',
    ]);
    const from = { ...years(700), upper: null };
    expect(eventsIn(from, timeline).certain.map((event) => event.id)).toEqual(['outside']);
  });
});
