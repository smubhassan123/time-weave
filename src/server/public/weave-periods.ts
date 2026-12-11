import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDateYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import { extentWithin } from '@/shared/model';
import type { NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { compareInTime, isUnplaced, timeKeyOf } from './extent';

/** How many of its busiest people a period lists. */
export const PERIOD_PEOPLE = 3;

/** A person and how many of a period's events they took part in. */
export interface PeriodPerson {
  readonly id: string;
  readonly name: string;
  readonly events: number;
}

/** A period of the release, as weave v2 lists it (M85) and opens it (M87). */
export interface WeavePeriod {
  readonly id: string;
  readonly name: string;
  /** The window the period may cover, as the release resolved it. Never narrowed or filled in. */
  readonly extent: NumrangeBounds;
  /** Its years, or `null` when a side of the extent is open. */
  readonly years: DateWords | null;
  /** The events (display class `event`) whose whole window lies inside the extent. */
  readonly events: number;
  /** The people with the most of those events, most first, at most `PERIOD_PEOPLE`. */
  readonly busiest: readonly PeriodPerson[];
}

/**
 * What `busiestIn` counts, held by the periods reader so that a window of years is counted from
 * the same read as a period: every placed event of display class `event` with its extent and the
 * people (never groups) who took part, and the people's names.
 */
export interface CountedEvents {
  readonly events: readonly {
    readonly id: string;
    readonly extent: NumrangeBounds;
    readonly people: readonly string[];
  }[];
  readonly names: Readonly<Record<string, string>>;
}

/** The periods of one release, in time order, and the events they were counted from. */
export interface WeavePeriods {
  readonly release: number;
  readonly periods: readonly WeavePeriod[];
  readonly counted: CountedEvents;
}

/**
 * How many events lie inside `extent` (the whole window each may fall in is inside it, by
 * `extentWithin`) and the people with the most of them: at most `PERIOD_PEOPLE`, most events
 * first, a person counted once for an event, a tie broken by name. A period and a range of years
 * (M93) are counted by this one function. An open side holds everything on that side, and an
 * event with no calendar bound was never counted in.
 */
export function busiestIn(
  extent: NumrangeBounds,
  counted: CountedEvents,
): { readonly events: number; readonly busiest: readonly PeriodPerson[] } {
  const inside = counted.events.filter((event) => extentWithin(event.extent, extent));
  const eventsOf = new Map<string, number>();
  for (const event of inside) {
    for (const person of event.people) {
      eventsOf.set(person, (eventsOf.get(person) ?? 0) + 1);
    }
  }
  const busiest = [...eventsOf]
    .map(([id, events]) => ({ id, name: counted.names[id] ?? id, events }))
    .sort((a, b) => b.events - a.events || compareText(a.name, b.name) || compareText(a.id, b.id))
    .slice(0, PERIOD_PEOPLE);
  return { events: inside.length, busiest };
}

/**
 * Every period event of a release with how many events fall in it and who has the most of them
 * (the landing's "A period", and the people a period's weave starts with).
 *
 * An event is inside a period when the whole window it may fall in lies inside the window the
 * period may cover (`extentWithin`), so an event that only overlaps the period is not counted,
 * and an event with no calendar bound is never inside. A period with no calendar bound at all is
 * left out: it has no extent to hold anything. A period open on one side holds the events that
 * lie inside its other side. Nothing is narrowed to a date that the release does not give.
 */
export async function getWeavePeriods(
  deps: PublicDeps,
  release: PublishedRelease,
): Promise<WeavePeriods> {
  const { content, timing } = deps.repos;
  const [periodIds, eventIds, entities] = await Promise.all([
    content.eventIdsOfClass(release, 'period'),
    content.eventIdsOfClass(release, 'event'),
    content.releasedEntities(release),
  ]);
  const people = entities.filter((entity) => entity.entity_type === 'person');
  const [resolvedPeriods, resolvedEvents, rows, participations] = await Promise.all([
    timing.resolved(release, periodIds),
    timing.resolved(release, eventIds),
    content.eventSummaries(release, periodIds),
    content.participations(
      release,
      people.map((person) => person.id),
    ),
  ]);
  const titles = new Map(rows.map((row) => [row.event_id, row.title]));
  const peopleOf = new Map<string, Set<string>>();
  for (const row of participations) {
    peopleOf.set(row.event_id, (peopleOf.get(row.event_id) ?? new Set()).add(row.entity_id));
  }
  const counted: CountedEvents = {
    events: resolvedEvents
      .filter((event) => !isUnplaced(event))
      .map((event) => ({
        id: event.eventId,
        extent: event.possibleExtent,
        people: [...(peopleOf.get(event.eventId) ?? [])],
      })),
    names: Object.fromEntries(people.map((person) => [person.id, person.version.display_name])),
  };

  const periods = resolvedPeriods
    .filter((period) => !isUnplaced(period) && titles.has(period.eventId))
    .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)))
    .map((period): WeavePeriod => {
      const { events, busiest } = busiestIn(period.possibleExtent, counted);
      return {
        id: period.eventId,
        name: titles.get(period.eventId) ?? period.eventId,
        extent: period.possibleExtent,
        years: labelDateYears(period.possibleExtent),
        events,
        busiest,
      };
    });
  return { release: release.number, periods, counted };
}
