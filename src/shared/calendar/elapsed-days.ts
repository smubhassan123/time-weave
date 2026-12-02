import type { ToDay } from './bucket';
import { CalendarError } from './errors';
import type { CalendarId } from './types';

/**
 * The shortest and longest span, in whole days, from a day to the day on which N years have
 * elapsed (its N-th anniversary), over every start day of a calendar (plan section 5.9).
 */
export interface ElapsedDays {
  readonly min: number;
  readonly max: number;
}

/** What `elapsedDays` needs to know about a calendar's leap cycle. */
export interface YearLengths {
  readonly id: CalendarId;
  /** The calendar's date to axis day conversion. */
  readonly toDay: ToDay;
  /** Years after which the leap pattern repeats: 400 Gregorian, 4 Julian, 30 Hijri. */
  readonly cycleYears: number;
  /** The largest N this calendar accepts. */
  readonly maxYears: number;
}

/** Throws `CalendarError` unless `years` is a whole number from 0 to the calendar's limit. */
export function assertElapsedYears(
  calendar: Pick<YearLengths, 'id' | 'maxYears'>,
  years: number,
): void {
  if (!Number.isInteger(years) || years < 0 || years > calendar.maxYears) {
    throw new CalendarError(
      `${calendar.id}: years must be a whole number from 0 to ${String(calendar.maxYears)}`,
    );
  }
}

/**
 * The elapsed days of N years, from the leap cycle alone.
 *
 * An anniversary shifts the year and keeps the month and day, so the days it spans are the days
 * from 1 January (1 Muharram) of year `a` to that of year `a + N`, for the one `a` that holds
 * the start day's leap day or leap-year length. That holds for a start day on 29 February (or
 * 30 Dhu al-Hijjah) too, read either as the last day of the month or as the next day: both
 * readings span exactly the days of some run of N consecutive years. So the envelope is the
 * minimum and maximum of `start(a + N) - start(a)` over the `a` of one cycle. Every start of a
 * year is such a day, so both bounds are reached; none is narrower than any start day's span.
 */
export function elapsedDays(calendar: YearLengths, years: number): ElapsedDays {
  assertElapsedYears(calendar, years);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let year = 1; year <= calendar.cycleYears; year += 1) {
    const span = calendar.toDay(year + years, 1, 1) - calendar.toDay(year, 1, 1);
    min = Math.min(min, span);
    max = Math.max(max, span);
  }
  return { min, max };
}
