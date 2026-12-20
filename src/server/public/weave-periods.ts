import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDateYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import { extentWithin } from '@/shared/model';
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
  /** The innermost other period with years on both sides that the extent lies inside (`parentsOf`), or `null` for a top-level period. */
  readonly parent: string | null;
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

/** Both sides of the extent are known. */
const isBounded = ({ lower, upper }: NumrangeBounds): boolean => lower !== null && upper !== null;

/**
 * The parent of each period (M97), by index: the innermost other period whose extent contains its
 * own by `extentWithin`, or `null`. Only a period with years on both sides can be a parent, as an
 * open side has no known extent to hold anything; so a period open on a side has none either.
 * Periods with the same extent nest in the order given (the earlier is the parent of the later,
 * never both of each other), and where two parents contain a period without nesting in each
 * other, the earlier one is chosen. `periods` are in time order.
 */
export function parentsOf(
  periods: readonly Pick<WeavePeriod, 'id' | 'extent'>[],
): (string | null)[] {
  const nestsIn = (inner: number, outer: number): boolean => {
    const [a, b] = [periods[inner]?.extent, periods[outer]?.extent];
    if (a === undefined || b === undefined || inner === outer || !isBounded(b)) {
      return false;
    }
    return extentWithin(a, b) && (!extentWithin(b, a) || outer < inner);
  };
  return periods.map((_, inner) => {
    const parents = periods.map((__, index) => index).filter((outer) => nestsIn(inner, outer));
    const parent = parents.find((outer) => !parents.some((other) => nestsIn(other, outer)));
    return parent === undefined ? null : (periods[parent]?.id ?? null);
  });
}

/**
 * The periods either side of `period` (M97), for "‹ previous" and "next ›": its siblings, the
 * periods with the same parent, in time order. The top-level periods are siblings of each other,
 * so a nested period never sits next to its parent.
 */
export function periodNeighbours(
  period: WeavePeriod,
  periods: readonly WeavePeriod[],
): { readonly previous: WeavePeriod | null; readonly next: WeavePeriod | null } {
  const siblings = periods.filter((one) => one.parent === period.parent);
  const at = siblings.findIndex((one) => one.id === period.id);
  return { previous: siblings[at - 1] ?? null, next: siblings[at + 1] ?? null };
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
 * lie inside its other side. Nothing is narrowed to a date that the release does not give. Each
 * period names its parent (`parentsOf`), so the landing and the previous / next links can tell the
 * top-level periods from the ones inside them.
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
  const placed = resolvedPeriods
    .filter((period) => !isUnplaced(period) && titles.has(period.eventId))
    .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  const parents = parentsOf(
    placed.map((period) => ({ id: period.eventId, extent: period.possibleExtent })),
  );
  const periods = placed.map((period, index): WeavePeriod => {
    const { events, busiest } = busiestIn(period.possibleExtent, timeline);
    return {
      id: period.eventId,
      name: titles.get(period.eventId) ?? period.eventId,
      extent: period.possibleExtent,
      years: labelDateYears(period.possibleExtent),
      parent: parents[index] ?? null,
      events,
      busiest,
    };
  });
  return { release: release.number, periods };
}
