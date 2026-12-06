import { SECONDS_PER_DAY } from '@/shared/calendar';
import { assertNever } from '@/shared/helpers';
import type {
  CrossSectionAt,
  EventSummary,
  NumrangeBounds,
  PassageKind,
  WeaveBand,
  WeavePassage,
  WeavePassages,
} from '@/shared/model';
import { addRational, compareRational, formatRational, parseRational } from '@/shared/timing';

import { extentOf } from './marks';

/**
 * Which passages the bands of the weave place, and which passages a moment holds (M56). A passage
 * has no time of its own: it is at the events it was revealed or said during, or across the era
 * it is placed in, with the event's own timing. Nothing here dates a passage or picks a point of
 * a window; an event the release has no calendar bound for places nothing.
 */

/** The passages each band is of: the Quran by revelation, hadith by when they were said. */
export const BAND_KIND: Record<WeaveBand, PassageKind> = {
  revelation: 'quran',
  hadith: 'hadith',
};

/** A passage at one event it was revealed or said during; one that has two events has two. */
export interface BandPoint {
  /** `{passage}:{event}`, which tells the points of one band apart. */
  readonly key: string;
  readonly passage: WeavePassage;
  readonly eventId: string;
}

/** The passages of a band that are placed in one era, which the band draws as one span. */
export interface BandEra {
  readonly eventId: string;
  readonly name: string;
  readonly passages: readonly WeavePassage[];
}

/** The points and the eras of a band, in the order of the passages (reference order). */
export function bandPlacements(
  passages: WeavePassages,
  band: WeaveBand,
): { readonly points: readonly BandPoint[]; readonly eras: readonly BandEra[] } {
  const own = passages.passages.filter((passage) => passage.kind === BAND_KIND[band]);
  const eras = new Map<string, { name: string; passages: WeavePassage[] }>();
  for (const passage of own) {
    if (passage.era !== null) {
      const held = eras.get(passage.era.eventId) ?? { name: passage.era.name, passages: [] };
      eras.set(passage.era.eventId, { ...held, passages: [...held.passages, passage] });
    }
  }
  return {
    points: own.flatMap((passage) =>
      passage.eventIds.map((eventId) => ({ key: `${passage.id}:${eventId}`, passage, eventId })),
    ),
    eras: [...eras.entries()].map(([eventId, era]) => ({ eventId, ...era })),
  };
}

/** Which side of a window comes first, and whether the two meet at a shared edge that is in both. */
function endsBefore(a: NumrangeBounds, b: NumrangeBounds): boolean {
  if (a.upper === null || b.lower === null) {
    return false;
  }
  const order = compareRational(parseRational(a.upper), parseRational(b.lower));
  return order < 0 || (order === 0 && !(a.upperInclusive && b.lowerInclusive));
}

/** Whether two windows share a moment; an open side runs on for ever, so it never ends before. */
export function windowsOverlap(a: NumrangeBounds, b: NumrangeBounds): boolean {
  return !endsBefore(a, b) && !endsBefore(b, a);
}

/** An event the release has some calendar bound for, as the window it could occupy. */
function windowOf(event: EventSummary | undefined): NumrangeBounds | null {
  return event === undefined || event.timing.status === 'unbounded' ? null : extentOf(event.timing);
}

/**
 * The window the reading line asks about: the extent of the event it is on, the day it is on, or
 * the span it was put on. `null` for an event the weave has no timing for.
 */
export function momentWindow(
  at: CrossSectionAt,
  events: readonly EventSummary[],
): NumrangeBounds | null {
  switch (at.kind) {
    case 'event':
      return windowOf(events.find((event) => event.id === at.eventId));
    case 'instant':
      return {
        lower: at.at,
        lowerInclusive: true,
        upper: formatRational(
          addRational(parseRational(at.at), parseRational(String(SECONDS_PER_DAY))),
        ),
        upperInclusive: false,
      };
    case 'span':
      return { lower: at.from, lowerInclusive: true, upper: at.to, upperInclusive: false };
    default:
      return assertNever(at);
  }
}

/** A passage the reading line's panel lists, and where it is placed. */
export interface MomentPassage {
  readonly id: string;
  readonly referenceText: string;
  /** The event it was revealed or said during, or the era it is placed in. */
  readonly placedAt: string;
}

/**
 * The passages whose event, or whose era, could fall in `window`: each once, at the first place
 * that does, in the order of the passages. A passage is only listed for a place the release can
 * bound, and an event that is merely tied to a passage ("about") places nothing.
 */
export function passagesInWindow(
  passages: WeavePassages,
  window: NumrangeBounds,
): readonly MomentPassage[] {
  const events = new Map(passages.events.map((event) => [event.id, event]));
  const overlaps = (eventId: string) => {
    const where = windowOf(events.get(eventId));
    return where !== null && windowsOverlap(where, window);
  };
  return passages.passages.flatMap((passage): MomentPassage[] => {
    const eventId = passage.eventIds.find(overlaps);
    if (eventId !== undefined) {
      return [
        {
          id: passage.id,
          referenceText: passage.referenceText,
          placedAt: events.get(eventId)?.title ?? '',
        },
      ];
    }
    return passage.era !== null && overlaps(passage.era.eventId)
      ? [{ id: passage.id, referenceText: passage.referenceText, placedAt: passage.era.name }]
      : [];
  });
}
