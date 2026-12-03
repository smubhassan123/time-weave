import { ceilDay, dayToAxisValue, floorDay, validateWindow } from './axis';
import { getCalendar } from './calendars';
import { CalendarError } from './errors';
import { yearRangeLabel } from './labels';
import type { AxisWindow, CalendarId, YearKind } from './types';

/**
 * Ages and year counts as bounds on the axis (plan section 5.9).
 *
 * `age`: "N full years after" (completed years, N may be 0). `era`: "in the Nth year after",
 * counting from 1. They are two readings of a year count, and they stay two envelopes: the Nth
 * year of an era is the same span as age N - 1.
 */
export type YearCountForm = 'age' | 'era';

/** A completed-years range read back from an elapsed-time bound. `null` means no upper limit. */
export interface YearRange {
  readonly minYears: number;
  readonly maxYears: number | null;
  readonly label: string;
}

/**
 * The bound on `later - earlier`, in axis seconds, of a year count in a calendar: `E.start -
 * birth` for "aged N at E", or `X - A` for "in the Nth year counting from A".
 *
 * For completed years `n` (`n = N` for an age, `n = N - 1` for the Nth year of an era), the later
 * day is on or after the n-th anniversary of the earlier and before the next one. So the days
 * between the two fall in `[minElapsed(n), maxElapsed(n + 1) - 1]`. The points are instants
 * anywhere inside their days, so the seconds between them are more than `(Dmin - 1)` days and
 * less than `(Dmax + 1)` days, both ends exclusive. Never narrower than exact arithmetic;
 * a few days wider at most.
 */
export function yearCountEnvelope(
  calendarId: CalendarId,
  form: YearCountForm,
  years: number,
): AxisWindow {
  if (form === 'era' && (!Number.isInteger(years) || years < 1)) {
    throw new CalendarError(`${calendarId}: the Nth year of an era counts from 1`);
  }
  const completed = form === 'era' ? years - 1 : years;
  const calendar = getCalendar(calendarId);
  const fewest = calendar.minElapsed(completed);
  const most = calendar.maxElapsed(completed + 1) - 1;
  return {
    lower: dayToAxisValue(fewest - 1),
    lowerInclusive: false,
    upper: dayToAxisValue(most + 1),
    upperInclusive: false,
  };
}

/** The smallest `n` from `low` to `high` where `holds` is true (false below it); null if none. */
function firstTrue(low: number, high: number, holds: (n: number) => boolean): number | null {
  if (!holds(high)) {
    return null;
  }
  let first = low;
  let last = high;
  while (first < last) {
    const middle = Math.floor((first + last) / 2);
    if (holds(middle)) {
      last = middle;
    } else {
      first = middle + 1;
    }
  }
  return first;
}

/**
 * The completed years an elapsed-time bound (axis seconds, as `yearCountEnvelope` makes and the
 * engine returns) allows, rounded outward, with its words: "between 23 and 26 solar years".
 *
 * It reverses `yearCountEnvelope`'s derivation. A bound of `s` seconds between two instants in
 * their days allows a day difference `D` with `floor(lower / day) <= D <= ceil(upper / day)`,
 * whatever the inclusivity. An age `n` is possible when some such `D` is in
 * `[minElapsed(n), maxElapsed(n + 1) - 1]`: `minYears` is the first `n` that reaches the lower
 * side, `maxYears` the last `n` that starts within the upper side. A side with no limit gives 0
 * or `null`. Throws `CalendarError` for an invalid window, one wholly before 0, or one beyond the
 * years the calendar supports.
 */
export function elapsedToYears(calendarId: CalendarId, window: AxisWindow): YearRange {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot read years from an invalid window: ${check.reason}`);
  }
  const calendar = getCalendar(calendarId);
  const limit = calendar.maxElapsedYears;
  const beyond = (): never => {
    throw new CalendarError(`${calendarId}: the elapsed time is beyond ${String(limit)} years`);
  };

  let minYears = 0;
  if (window.lower !== null) {
    const fewestDays = floorDay(window.lower);
    minYears =
      firstTrue(0, limit - 1, (n) => calendar.maxElapsed(n + 1) - 1 >= fewestDays) ?? beyond();
  }
  let maxYears: number | null = null;
  if (window.upper !== null) {
    const mostDays = ceilDay(window.upper);
    const tooMany = firstTrue(0, limit, (n) => calendar.minElapsed(n) > mostDays) ?? beyond();
    if (tooMany === 0) {
      throw new CalendarError(`${calendarId}: the elapsed time is before 0 days`);
    }
    maxYears = tooMany - 1;
  }
  return { minYears, maxYears, label: yearRangeLabel(calendarId, minYears, maxYears) };
}

/** The calendar whose years an age is counted in: the moon's are the Hijri calendar's, the sun's Gregorian. */
const AGE_CALENDAR = { lunar: 'hijri', solar: 'gregorian' } as const satisfies Record<
  YearKind,
  CalendarId
>;

/**
 * The completed years an age bound allows, in lunar or solar years, rounded outward. An age the
 * calendar has no reading of (before birth, or past its range) is `null`, not an error.
 */
export function ageYears(
  age: AxisWindow,
  kind: YearKind,
): Pick<YearRange, 'minYears' | 'maxYears'> | null {
  try {
    const { minYears, maxYears } = elapsedToYears(AGE_CALENDAR[kind], age);
    return { minYears, maxYears };
  } catch (error) {
    if (error instanceof CalendarError) {
      return null;
    }
    throw error;
  }
}

/**
 * An age or an elapsed time in words, from the years `ageYears` read: "63 lunar years",
 * "between 23 and 26 solar years", "at least 23 lunar years", or "an unknown number of solar
 * years" when nothing bounds it.
 */
export function ageLabel(kind: YearKind, years: Pick<YearRange, 'minYears' | 'maxYears'>): string {
  return yearRangeLabel(AGE_CALENDAR[kind], years.minYears, years.maxYears);
}
