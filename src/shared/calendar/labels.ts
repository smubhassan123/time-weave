import { compareAxisValues, floorDay, isDayStart, validateWindow } from './axis';
import { endDay, startDay, truncate } from './bucket';
import { getCalendar } from './calendars';
import { ceBucketOf, ceEndDay, ceStartDay } from './ce-display';
import { assertElapsedYears } from './elapsed-days';
import { CalendarError } from './errors';
import { formatBucket } from './format-bucket';
import { dayToHijri, hijriLabel, hijriToDay } from './hijri';
import type { AxisWindow, Bucket, CalendarId, Precision } from './types';

/** What `labelWindow` needs of a display calendar: its buckets, their edges, and their words. */
interface Display {
  /** The bucket of a precision that holds an axis day. Throws `CalendarError` where there is none. */
  readonly bucketOf: (day: number, precision: Precision) => Bucket;
  readonly startDay: (bucket: Bucket) => number;
  readonly endDay: (bucket: Bucket) => number;
  readonly format: (bucket: Bucket) => string;
}

const CE: Display = {
  bucketOf: ceBucketOf,
  startDay: ceStartDay,
  endDay: ceEndDay,
  format: formatBucket,
};

const HIJRI: Display = {
  bucketOf: (day, precision) => truncate(dayToHijri(day), precision),
  startDay: (bucket) => startDay(bucket, hijriToDay),
  endDay: (bucket) => endDay(bucket, hijriToDay),
  format: hijriLabel,
};

/** Where an axis value falls among the buckets of a display precision. */
interface Placement {
  readonly bucket: Bucket;
  /** The value is exactly the first instant of its bucket. */
  readonly atStart: boolean;
}

function place(display: Display, value: string, precision: Precision): Placement {
  const bucket = display.bucketOf(floorDay(value), precision);
  return { bucket, atStart: isDayStart(value) && display.startDay(bucket) === floorDay(value) };
}

/** The bucket right before this one. */
const previous = (display: Display, bucket: Bucket): Bucket =>
  display.bucketOf(display.startDay(bucket) - 1, bucket.precision);

function wordWindow(display: Display, window: AxisWindow, precision: Precision): string {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot label an invalid window: ${check.reason}`);
  }
  const { lower, upper } = window;
  if (lower === null) {
    if (upper === null) {
      return 'Date unknown';
    }
    const at = place(display, upper, precision);
    return !window.upperInclusive && at.atStart
      ? `Before ${display.format(at.bucket)}`
      : `On or before ${display.format(at.bucket)}`;
  }
  if (upper === null) {
    const at = place(display, lower, precision);
    return !window.lowerInclusive && at.atStart
      ? `After ${display.format(previous(display, at.bucket))}`
      : `On or after ${display.format(at.bucket)}`;
  }

  const first = place(display, lower, precision);
  const last = place(display, upper, precision);
  if (compareAxisValues(lower, upper) === 0) {
    return display.format(first.bucket);
  }
  // `(start of D, start of D+1]` is how "ended on D" is stored (section 5.7): it reads as D.
  const isEndedOn =
    !window.lowerInclusive &&
    first.atStart &&
    window.upperInclusive &&
    last.atStart &&
    display.endDay(first.bucket) === display.startDay(last.bucket);
  const lastBucket =
    !window.upperInclusive && last.atStart ? previous(display, last.bucket) : last.bucket;
  if (isEndedOn || display.startDay(first.bucket) === display.startDay(lastBucket)) {
    return `In ${display.format(first.bucket)}`;
  }
  return `Sometime between ${display.format(first.bucket)} and ${display.format(lastBucket)}`;
}

/**
 * The words for a possible-time window at a display precision (plan section 10.3, in the
 * CE convention). Every label is at least as wide as the window: a bound that does not sit
 * on a bucket boundary is rounded outward, and a label never names a midpoint.
 *
 * - exact singleton: the date, "5 March 1250 CE"
 * - one bucket: "In March 1250 CE"
 * - bounded: "Sometime between 1 March 1250 CE and 5 March 1250 CE"
 * - lower only: "After 4 March 1250 CE" (exclusive, on a boundary) or "On or after ..."
 * - upper only: "Before 5 March 1250 CE" (exclusive, on a boundary) or "On or before ..."
 * - no bounds: "Date unknown"
 */
export function labelWindow(window: AxisWindow, precision: Precision): string {
  return wordWindow(CE, window, precision);
}

/**
 * The same words in Hijri: "In Rabīʿ I 1 AH", "Sometime between Ṣafar 1 AH and Rabīʿ I 1 AH".
 * Months are the arithmetic months of the calendar, and a window is rounded outward to whole
 * buckets, so a window the sighting tolerance carries over a month's edge names both months
 * and never a midpoint. `null` where there is no Hijri label: a window that touches a day
 * before 1 Muḥarram 1 AH (a missing date stays missing, so the caller shows CE).
 */
export function labelHijriWindow(window: AxisWindow, precision: Precision): string | null {
  try {
    return wordWindow(HIJRI, window, precision);
  } catch (error) {
    if (error instanceof CalendarError && validateWindow(window).ok) {
      return null;
    }
    throw error;
  }
}

/** The last axis day a window with an upper bound touches: an exclusive bound at midnight belongs to the day before. */
function lastDayOf(window: AxisWindow, upper: string): number {
  return floorDay(upper) - (!window.upperInclusive && isDayStart(upper) ? 1 : 0);
}

/**
 * Whether the window lies within one calendar day: a date known to the day, which a reader sees
 * as a day and not as a range. An open side, or a window over two days, is a range.
 */
export function isOneDay(window: AxisWindow): boolean {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot read an invalid window: ${check.reason}`);
  }
  const { lower, upper } = window;
  if (lower === null || upper === null) {
    return false;
  }
  return floorDay(lower) === lastDayOf(window, upper);
}

/** The year name of an axis day in a display calendar: "570 CE", "44 BCE", "3 AH". */
function yearOfDay(day: number, calendarId: 'ce' | 'hijri'): string {
  if (calendarId === 'ce') {
    return formatBucket(ceBucketOf(day, 'year'));
  }
  const { year } = getCalendar('hijri').fromDay(day);
  return getCalendar('hijri').label({ precision: 'year', year });
}

/**
 * The years a window can fall in, for a place with room for a year and no more (the lifespan on
 * a card): "570 CE", or "605–615 CE" for every year the window touches, so never narrower than
 * the window. A window with an open side has no short label, and neither has a Hijri label of a
 * day before 1 AH: both give `null`, because a missing date stays missing.
 */
export function labelYears(window: AxisWindow, calendarId: 'ce' | 'hijri'): string | null {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot label an invalid window: ${check.reason}`);
  }
  const { lower, upper } = window;
  if (lower === null || upper === null) {
    return null;
  }
  const lastDay = lastDayOf(window, upper);
  try {
    const first = yearOfDay(floorDay(lower), calendarId);
    const last = yearOfDay(lastDay, calendarId);
    if (first === last) {
      return first;
    }
    // "605 CE" to "615 CE" reads "605–615 CE"; across an era it keeps both ("5 BCE–3 CE").
    const [firstNumber, firstEra] = first.split(' ');
    const [, lastEra] = last.split(' ');
    return firstEra === lastEra ? `${firstNumber ?? first}–${last}` : `${first}–${last}`;
  } catch (error) {
    if (error instanceof CalendarError) {
      return null;
    }
    throw error;
  }
}

/** "63 lunar years", "1 solar year". The calendar says whether years are lunar or solar. */
function yearsWords(calendarId: CalendarId, years: number, plural = years !== 1): string {
  const { yearKind, maxElapsedYears } = getCalendar(calendarId);
  assertElapsedYears({ id: calendarId, maxYears: maxElapsedYears }, years);
  return `${String(years)} ${yearKind} ${plural ? 'years' : 'year'}`;
}

/**
 * "About 63 lunar years": the label for approximate wording (plan sections 5.9 and 5.12). It
 * carries no bound. Throws `CalendarError` unless `years` is a whole number the calendar accepts.
 */
export function aboutYearsLabel(calendarId: CalendarId, years: number): string {
  return `About ${yearsWords(calendarId, years)}`;
}

/**
 * Completed years read back from an elapsed-time bound, rounded outward: "63 lunar years",
 * "between 23 and 26 solar years", "at least 23 solar years" (no upper limit), or
 * "an unknown number of solar years" (no limit at all).
 */
export function yearRangeLabel(
  calendarId: CalendarId,
  minYears: number,
  maxYears: number | null,
): string {
  if (maxYears === null) {
    return minYears === 0
      ? `an unknown number of ${getCalendar(calendarId).yearKind} years`
      : `at least ${yearsWords(calendarId, minYears)}`;
  }
  if (minYears === maxYears) {
    return yearsWords(calendarId, minYears);
  }
  // A range is always plural, and its larger count ends the phrase: "between 0 and 1 solar years".
  return `between ${String(minYears)} and ${yearsWords(calendarId, maxYears, true)}`;
}

/**
 * What a window reads as in both calendars: "AH" and "CE" slots for the reader's choice of order.
 * `ah` is `null` where there are no Hijri words (the window touches a day before 1 AH), so a
 * page shows the CE words alone and never the same date twice.
 */
export interface DateWords {
  readonly ah: string | null;
  readonly ce: string;
}

/**
 * The precision a window is worded at: its day for a window of a week or less (a Hijri day is
 * five days wide), its month for up to two months, and its year otherwise. A window with an open
 * side is worded at its year.
 */
function wordingPrecision(window: AxisWindow): Precision {
  if (window.lower === null || window.upper === null) {
    return 'year';
  }
  const days = floorDay(window.upper) - floorDay(window.lower);
  if (days <= 7) {
    return 'day';
  }
  return days <= 62 ? 'month' : 'year';
}

/**
 * The words for when an event may have been, in both calendars: `labelWindow` in CE and
 * `labelHijriWindow` in Hijri, at the same precision. A window with no bound at all is `null` (a
 * missing date stays missing). The Hijri words are `null` where there is no Hijri label (the
 * window reaches back before 1 AH, or crosses it), so the CE words stand alone.
 */
export function labelDates(window: AxisWindow): DateWords | null {
  if (window.lower === null && window.upper === null) {
    return null;
  }
  const precision = wordingPrecision(window);
  const ce = labelWindow(window, precision);
  return { ah: labelHijriWindow(window, precision), ce };
}

/**
 * Date words read after a verb: the lead-in of a window's wording loses its capital, so "Born"
 * then "In 570 CE" reads "Born in 570 CE". A month name or a number keeps its form.
 */
export function afterVerb(words: DateWords): DateWords {
  const lower = (text: string) =>
    text.replace(/^(In|Sometime|After|Before|On)\b/, (lead) => lead.toLowerCase());
  return { ah: words.ah === null ? null : lower(words.ah), ce: lower(words.ce) };
}

/**
 * The years of a window in both calendars, short enough for a list row: "610–612 CE" and the
 * Hijri years of the same days. `null` when the window has an open side (see `labelYears`). The
 * Hijri words are `null` for a window that touches a day before 1 AH.
 */
export function labelDateYears(window: AxisWindow): DateWords | null {
  const ce = labelYears(window, 'ce');
  return ce === null ? null : { ah: labelYears(window, 'hijri'), ce };
}

/**
 * The years of a window as a list row says them (`labelDateYears`), or, for a window with an open
 * side that has no short years, its wording in full (`labelDates`: "After 610 CE"). `null` only
 * when the window has no bound at all.
 */
export function labelEventYears(window: AxisWindow): DateWords | null {
  return labelDateYears(window) ?? labelDates(window);
}

/** The year of an axis day in both calendars, `ah` being `null` for a day before 1 AH. */
function yearWordsOfDay(day: number): DateWords {
  try {
    return { ah: yearOfDay(day, 'hijri'), ce: yearOfDay(day, 'ce') };
  } catch (error) {
    if (error instanceof CalendarError) {
      return { ah: null, ce: yearOfDay(day, 'ce') };
    }
    throw error;
  }
}

/**
 * The year a window starts in and the year it ends in, each in both calendars: "622 CE" and
 * "1 AH" for the first, "632 CE" and "10 AH" for the last, so a range of whole years can be titled
 * "From 1 AH" or "Up to 632 CE". A side the window leaves open is `null`.
 */
export function labelYearEdges(window: AxisWindow): {
  readonly first: DateWords | null;
  readonly last: DateWords | null;
} {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot label an invalid window: ${check.reason}`);
  }
  const { lower, upper } = window;
  return {
    first: lower === null ? null : yearWordsOfDay(floorDay(lower)),
    last: upper === null ? null : yearWordsOfDay(lastDayOf(window, upper)),
  };
}
