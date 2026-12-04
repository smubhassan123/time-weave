import { labelDates } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { compareDecimal, compareText, parseDecimal } from '@/shared/helpers';
import type { Endpoint, NumrangeBounds, PathTimingResponse } from '@/shared/model';

/**
 * What the rules say about when the steps of a path happened, from `GET /author/path-timing`
 * (plan 2.7: a path's order is the author's and asserts no timing, so this only describes it).
 * Everything is compared as exact windows: a step is "earlier in time" only when it surely ended
 * before the step it follows began, and a window with no bound on the side that matters says
 * nothing. No midpoint is ever taken.
 */

interface EventWindows {
  readonly start: NumrangeBounds;
  readonly end: NumrangeBounds;
}

/** The windows of each event of the next release, by id. */
export type TimingOfEvents = ReadonlyMap<string, EventWindows>;

export function timingOfEvents(response: PathTimingResponse): TimingOfEvents {
  return response.status === 'available'
    ? new Map(response.events.map(({ eventId, start, end }) => [eventId, { start, end }]))
    : new Map();
}

/** A step's place in time: its first point's window, and its last point's window. */
interface Span {
  readonly first: NumrangeBounds;
  readonly last: NumrangeBounds;
}

/** The span of a step: the whole event, or one end of it; `null` when the event is not solved. */
export function spanOfStep(
  timing: TimingOfEvents,
  step: { readonly eventId: string; readonly endpoint: Endpoint | null },
): Span | null {
  const windows = timing.get(step.eventId);
  if (windows === undefined) {
    return null;
  }
  if (step.endpoint === null) {
    return { first: windows.start, last: windows.end };
  }
  const own = windows[step.endpoint];
  return { first: own, last: own };
}

/** The window a step may have fallen in, from the earliest it could begin to the latest it could end. */
export const windowOfSpan = (span: Span): NumrangeBounds => ({
  lower: span.first.lower,
  lowerInclusive: span.first.lowerInclusive,
  upper: span.last.upper,
  upperInclusive: span.last.upperInclusive,
});

/**
 * A step's dates in both calendars, as the reading page words them; `null` when the step's event
 * is not solved or has no bound at all (a missing date stays missing).
 */
export function datesOfStep(
  timing: TimingOfEvents,
  step: { readonly eventId: string; readonly endpoint: Endpoint | null },
): DateWords | null {
  const span = spanOfStep(timing, step);
  return span === null ? null : labelDates(windowOfSpan(span));
}

/**
 * Whether `earlier` surely ended before `later` began: its latest end is before the earliest
 * start of `later`. Touching windows count only when one of the two sides is open at that point,
 * since two closed sides could be the same moment.
 */
export function surelyBefore(earlier: Span, later: Span): boolean {
  const end = earlier.last;
  const start = later.first;
  if (end.upper === null || start.lower === null) {
    return false;
  }
  const order = compareDecimal(parseDecimal(end.upper), parseDecimal(start.lower));
  return order < 0 || (order === 0 && !(end.upperInclusive && start.lowerInclusive));
}

/**
 * For each step, the number (from 1) of the step before it that it is surely earlier in time
 * than, or `null` when it is not, or either has no place in time. Reordering needs no new
 * read: this is a function of the order and the windows.
 */
export function earlierNotes(
  steps: readonly { readonly eventId: string; readonly endpoint: Endpoint | null }[],
  timing: TimingOfEvents,
): (number | null)[] {
  return steps.map((step, index) => {
    const before = steps[index - 1];
    const own = spanOfStep(timing, step);
    const previous = before === undefined ? null : spanOfStep(timing, before);
    return own !== null && previous !== null && surelyBefore(own, previous) ? index : null;
  });
}

/**
 * The events in the order of their earliest possible start, then by id: the workspace timeline.
 * An event with no lower bound (or none solved) goes last, by id, so its place is never guessed.
 */
export function inTimelineOrder(eventIds: readonly string[], timing: TimingOfEvents): string[] {
  const startOf = (id: string): string | null => timing.get(id)?.start.lower ?? null;
  return [...eventIds].sort((a, b) => {
    const [from, to] = [startOf(a), startOf(b)];
    if (from !== null && to !== null) {
      return compareDecimal(parseDecimal(from), parseDecimal(to)) || compareText(a, b);
    }
    return from === null && to === null ? compareText(a, b) : from === null ? 1 : -1;
  });
}
