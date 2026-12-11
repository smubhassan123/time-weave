import 'server-only';

import { labelEventYears } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import type { EveryoneEvent, NumrangeBounds } from '@/shared/model';

import { eventsIn } from './release-timeline';
import type { ReleaseTimeline, TimelineEvent } from './release-timeline';

/** How many of an event's people a row names before "and N more". */
export const EVERYONE_NAMES = 3;

/** Every event of a window as the list of everyone's events shows it, certain first and then `maybe`. */
export interface EveryoneEvents {
  readonly certain: readonly EveryoneEvent[];
  readonly maybe: readonly EveryoneEvent[];
}

/** A row: the years of the event's window, and its first people by name (alphabetical, so the row never changes order). */
function rowOf(event: TimelineEvent, timeline: ReleaseTimeline): EveryoneEvent {
  const named = event.people
    .map((id) => ({
      name: timeline.names[id] ?? id,
      honorificKey: timeline.honorifics[id] ?? null,
    }))
    .sort((a, b) => compareText(a.name, b.name));
  return {
    id: event.id,
    title: event.title,
    years: labelEventYears(event.extent),
    names: named.slice(0, EVERYONE_NAMES),
    more: Math.max(0, named.length - EVERYONE_NAMES),
  };
}

/**
 * The list of everyone's events in a period or in years (M94): every placed event of the window,
 * whoever took part, from the release's timeline in memory. The events whose whole window lies
 * inside come first, then those that only overlap it, each in time order (`eventsIn`, the same
 * split as the period's and the range's own counts, so the numbers agree). No read of the
 * database: a row's date words, title and people names are all in the timeline.
 */
export function everyoneEventsIn(
  window: NumrangeBounds,
  timeline: ReleaseTimeline,
): EveryoneEvents {
  const { certain, maybe } = eventsIn(window, timeline);
  return {
    certain: certain.map((event) => rowOf(event, timeline)),
    maybe: maybe.map((event) => rowOf(event, timeline)),
  };
}
