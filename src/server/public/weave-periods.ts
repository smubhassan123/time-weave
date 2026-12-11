import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDateYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import type { NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { compareInTime, isUnplaced, timeKeyOf } from './extent';
import { eventsIn } from './release-timeline';
import type { ReleaseTimeline } from './release-timeline';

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

/** The periods of one release, in time order. */
export interface WeavePeriods {
  readonly release: number;
  readonly periods: readonly WeavePeriod[];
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
  timeline: ReleaseTimeline,
): { readonly events: number; readonly busiest: readonly PeriodPerson[] } {
  const inside = eventsIn(extent, timeline).certain;
  const eventsOf = new Map<string, number>();
  for (const event of inside) {
    for (const person of event.people) {
      eventsOf.set(person, (eventsOf.get(person) ?? 0) + 1);
    }
  }
  const busiest = [...eventsOf]
    .map(([id, events]) => ({ id, name: timeline.names[id] ?? id, events }))
    .sort((a, b) => b.events - a.events || compareText(a.name, b.name) || compareText(a.id, b.id))
    .slice(0, PERIOD_PEOPLE);
  return { events: inside.length, busiest };
}

/**
 * Every period event of a release with how many events fall in it and who has the most of them
 * (the landing's "A period", and the people a period's weave starts with), counted from the
 * release's timeline (`getReleaseTimeline`), so the resolved events are read once.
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
  timeline: ReleaseTimeline,
): Promise<WeavePeriods> {
  const { content, timing } = deps.repos;
  const periodIds = await content.eventIdsOfClass(release, 'period');
  const [resolvedPeriods, rows] = await Promise.all([
    timing.resolved(release, periodIds),
    content.eventSummaries(release, periodIds),
  ]);
  const titles = new Map(rows.map((row) => [row.event_id, row.title]));
  const periods = resolvedPeriods
    .filter((period) => !isUnplaced(period) && titles.has(period.eventId))
    .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)))
    .map((period): WeavePeriod => {
      const { events, busiest } = busiestIn(period.possibleExtent, timeline);
      return {
        id: period.eventId,
        name: titles.get(period.eventId) ?? period.eventId,
        extent: period.possibleExtent,
        years: labelDateYears(period.possibleExtent),
        events,
        busiest,
      };
    });
  return { release: release.number, periods };
}
