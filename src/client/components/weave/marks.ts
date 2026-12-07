import { HIJRI_DAY_TOLERANCE, SECONDS_PER_DAY } from '@/shared/calendar';
import { assertNever } from '@/shared/helpers';
import type {
  DateNote,
  DateWording,
  EventSummary,
  EventTiming,
  NumrangeBounds,
} from '@/shared/model';
import { addRational, compareRational, parseRational } from '@/shared/timing';
import type { Rational } from '@/shared/timing';

/**
 * The marks of the `Main` design board, and which one an event gets (plan 10.3). An event's mark
 * comes from its resolved timing and what the date rules add to it (`DateNote`), never from a
 * guess: a bound that is not there stays open, and no mark has a midpoint.
 *
 * "Shared moment" is not a shape of one event: it is what the layout draws across the lanes of
 * an event that two or more of the selected lives take part in (a gilt stitch).
 */
export const MARK_SHAPES = [
  'known-day',
  'known-period',
  'between',
  'after',
  'before',
  'span',
  'uncertain-span',
  'life',
  'continues',
  'period',
  'undated',
] as const;
export type MarkShape = (typeof MARK_SHAPES)[number];

export interface Mark {
  readonly shape: MarkShape;
  /** A life: the birth is only known to a window wider than a day, so the thread frays there. */
  readonly frayedStart: boolean;
  /** A life that has ended: the death is only known to a window wider than a day. */
  readonly frayedEnd: boolean;
  /** Word badges. Neither places the event anywhere. */
  readonly approximate: readonly DateWording[];
  readonly pending: readonly DateWording[];
}

const NO_NOTE: DateNote = { precision: null, approximate: [], pending: [] };
/**
 * The widest window a single known day normalizes to: a Hijri day is widened by the day
 * tolerance at each end for the sighting of the moon, so it is `1 + 2 × tolerance` days wide.
 */
const KNOWN_DAY = parseRational(
  String(BigInt(1 + 2 * HIJRI_DAY_TOLERANCE) * BigInt(SECONDS_PER_DAY)),
);

/** Both sides are known and no wider than a known day can be: an end the sources give to the day. */
export function knownToDay(window: NumrangeBounds): boolean {
  if (window.lower === null || window.upper === null) {
    return false;
  }
  return (
    compareRational(
      addRational(parseRational(window.lower), KNOWN_DAY),
      parseRational(window.upper),
    ) >= 0
  );
}

/**
 * Every moment the event could occupy, from the earliest its start could be to the latest its
 * end could be (the possible extent). For a momentary event this is its occurrence window.
 */
export function extentOf(timing: EventTiming): NumrangeBounds {
  return {
    lower: timing.start.lower,
    lowerInclusive: timing.start.lowerInclusive,
    upper: timing.end.upper,
    upperInclusive: timing.end.upperInclusive,
  };
}

/**
 * What a life's own events say of when it lived, for a life whose birth and death are both
 * unknown: from the earliest any of the events could be to the latest any could be. A side no
 * event bounds is not made up, so a life with only one side (or with bounds that contradict
 * each other) has no extent, and `null` is returned.
 */
export function eventsExtent(events: readonly EventSummary[]): NumrangeBounds | null {
  let first: { value: Rational; bound: NumrangeBounds } | null = null;
  let last: { value: Rational; bound: NumrangeBounds } | null = null;
  for (const { timing } of events) {
    const { lower, upper } = extentOf(timing);
    if (lower !== null) {
      const value = parseRational(lower);
      first =
        first === null || compareRational(value, first.value) < 0
          ? { value, bound: extentOf(timing) }
          : first;
    }
    if (upper !== null) {
      const value = parseRational(upper);
      last =
        last === null || compareRational(value, last.value) > 0
          ? { value, bound: extentOf(timing) }
          : last;
    }
  }
  if (first === null || last === null || compareRational(first.value, last.value) > 0) {
    return null;
  }
  return {
    lower: first.bound.lower,
    lowerInclusive: first.bound.lowerInclusive,
    upper: last.bound.upper,
    upperInclusive: last.bound.upperInclusive,
  };
}

/** The region of a duration that is certain (plan 10.4), as the bounds of its endpoints. */
export interface Occupancy {
  /** The earliest the event could start, or `null` when nothing limits it. */
  readonly from: string | null;
  /** The latest it could end, or `null` when nothing limits it (or it goes on). */
  readonly to: string | null;
  /** Every possible duration includes this region. `to` is `null` while the event goes on. */
  readonly core: { readonly from: string; readonly to: string | null } | null;
}

/**
 * The possible extent and the definite core of a duration: the core runs from the latest the
 * start could be to the earliest the end could be, and only when that is a stretch of time.
 * A missing bound gives no core on that side, and a core that is a single instant is no core.
 * An event that goes on (`ongoing`) has no end, so its core runs on from the start.
 */
export function occupancyOf(timing: EventTiming, ongoing: boolean): Occupancy {
  const { start, end } = timing;
  const from = start.lower;
  const to = ongoing ? null : end.upper;
  if (start.upper === null) {
    return { from, to, core: null };
  }
  if (ongoing) {
    return { from, to, core: { from: start.upper, to: null } };
  }
  const coreEnd = end.lower;
  const isStretch =
    coreEnd !== null && compareRational(parseRational(start.upper), parseRational(coreEnd)) < 0;
  return { from, to, core: isStretch ? { from: start.upper, to: coreEnd } : null };
}

function momentaryShape(timing: EventTiming, note: DateNote): MarkShape {
  switch (timing.status) {
    case 'unbounded':
      return 'undated';
    case 'exact':
      return 'known-day';
    case 'lower_only':
      return 'after';
    case 'upper_only':
      return 'before';
    case 'bounded': {
      // A known month or year is only that while the bound is the author's own date: once other
      // rules have narrowed it, it is a window the engine found, not a known month.
      const precision = timing.basis === 'source' ? note.precision : null;
      if (precision === 'month' || precision === 'year') {
        return 'known-period';
      }
      // The window of a known day is the calendar's own day window, whatever its width.
      return precision === 'day' || precision === 'instant' ? 'known-day' : 'between';
    }
    default:
      return assertNever(timing.status);
  }
}

function durationShape(event: EventSummary, ongoing: boolean): MarkShape {
  const { timing } = event;
  if (timing.status === 'unbounded') {
    return 'undated';
  }
  switch (event.displayClass) {
    case 'lifespan':
      return ongoing ? 'continues' : 'life';
    case 'period':
      return 'period';
    case 'event':
    case 'phase':
    case 'tenure':
    case 'residence':
      // Solid all the way only when both ends are known to a day; otherwise the ends are hatched.
      return knownToDay(timing.start) && (ongoing || knownToDay(timing.end))
        ? 'span'
        : 'uncertain-span';
    default:
      return assertNever(event.displayClass);
  }
}

/**
 * The mark of an event. `ongoing` is for the lifespan of an entity that still exists. A life
 * frays at an end whose date is a window wider than a day, never at one the sources give exactly.
 */
export function markOf(event: EventSummary, note: DateNote = NO_NOTE, ongoing = false): Mark {
  const shape =
    event.kind === 'duration' ? durationShape(event, ongoing) : momentaryShape(event.timing, note);
  const isLife = shape === 'life' || shape === 'continues';
  return {
    shape,
    frayedStart: isLife && !knownToDay(event.timing.start),
    frayedEnd: shape === 'life' && !knownToDay(event.timing.end),
    approximate: note.approximate,
    pending: note.pending,
  };
}
