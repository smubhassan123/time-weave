import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { extentWithin, extentsOverlap } from '@/shared/model';
import type { NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { compareInTime, isUnplaced, timeKeyOf } from './extent';
import { namesOf } from './views';

/** An event of display class `event` that the release places: what the windows and lists read of it. */
export interface TimelineEvent {
  readonly id: string;
  readonly title: string;
  /** The window the event may fall in, as the release resolved it. Never narrowed or filled in. */
  readonly extent: NumrangeBounds;
  /** The people (never groups) who took part. */
  readonly people: readonly string[];
}

/**
 * Every placed event of display class `event` of one release, in time order (earliest bound, then
 * id), and the display names of the release's people. It is the one read of the release's resolved
 * events: the periods' counts and busiest people (`getWeavePeriods`, `busiestIn`), the counts of
 * a window, and weave v2's list of everyone's events (M94) are all taken from it in memory.
 */
export interface ReleaseTimeline {
  readonly release: number;
  readonly events: readonly TimelineEvent[];
  readonly names: Readonly<Record<string, string>>;
  /** The honorific key of each person who has one (a row's names carry it). */
  readonly honorifics: Readonly<Record<string, string>>;
}

/**
 * The events that lie in `window` and the ones that only might, each in time order. An event is
 * certain when the whole window it may fall in lies inside `window` (`extentWithin`), and `maybe`
 * when it only overlaps it (`extentsOverlap`). An open side of `window` holds everything on that
 * side. An event with no calendar bound was never placed, so it is in neither. Every count and
 * list of a period or a range of years is this one split, so they agree.
 */
export function eventsIn(
  window: NumrangeBounds,
  timeline: Pick<ReleaseTimeline, 'events'>,
): { readonly certain: readonly TimelineEvent[]; readonly maybe: readonly TimelineEvent[] } {
  const certain: TimelineEvent[] = [];
  const maybe: TimelineEvent[] = [];
  for (const event of timeline.events) {
    if (extentWithin(event.extent, window)) {
      certain.push(event);
    } else if (extentsOverlap(event.extent, window)) {
      maybe.push(event);
    }
  }
  return { certain, maybe };
}

/**
 * Reads the timeline of a release: its events of display class `event` with their resolved
 * windows, titles and people, and the names of its people. Events the release does not place
 * (no calendar bound at either end) are left out, as is any with no title row.
 */
export async function readReleaseTimeline(
  deps: PublicDeps,
  release: PublishedRelease,
): Promise<ReleaseTimeline> {
  const { content, timing } = deps.repos;
  const [eventIds, entities] = await Promise.all([
    content.eventIdsOfClass(release, 'event'),
    content.releasedEntities(release),
  ]);
  const people = entities.filter((entity) => entity.entity_type === 'person');
  const [resolved, rows, participations] = await Promise.all([
    timing.resolved(release, eventIds),
    content.eventSummaries(release, eventIds),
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
  return {
    release: release.number,
    events: resolved
      .filter((event) => !isUnplaced(event) && titles.has(event.eventId))
      .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)))
      .map((event) => ({
        id: event.eventId,
        title: titles.get(event.eventId) ?? event.eventId,
        extent: event.possibleExtent,
        people: [...(peopleOf.get(event.eventId) ?? [])],
      })),
    names: Object.fromEntries(people.map((person) => [person.id, person.version.display_name])),
    honorifics: Object.fromEntries(
      people.flatMap((person) => {
        const { honorificKey } = namesOf(person);
        return honorificKey === null ? [] : [[person.id, honorificKey]];
      }),
    ),
  };
}
