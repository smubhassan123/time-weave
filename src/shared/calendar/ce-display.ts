import { endDay, startDay, truncate } from './bucket';
import { dayToGregorian, dayToJulian, gregorianToDay, julianToDay } from './day-number';
import { formatBucket } from './format-bucket';
import type { Bucket, DayBucket, Precision } from './types';

/**
 * The CE display convention (plan section 5.2): Julian dates before 15 October 1582, Gregorian
 * dates from then on. A CE bucket takes its calendar from its first day, so the year 1582 runs
 * from 1 January (Julian) to 1 January 1583 and October 1582 runs from 1 October (Julian) to
 * 1 November. The axis itself stays proleptic Gregorian.
 */
export const CE_LEGEND = 'CE dates are Julian before 15 October 1582 and Gregorian from then on.';

/** Axis day number of Gregorian 15 October 1582, the first day of the Gregorian convention. */
const CE_SWITCH_DAY = gregorianToDay(1582, 10, 15);

/** Converts a CE-convention date to an axis day. */
function ceToDay(year: number, month: number, day: number): number {
  const beforeSwitch = year < 1582 || (year === 1582 && (month < 10 || (month === 10 && day < 15)));
  return beforeSwitch ? julianToDay(year, month, day) : gregorianToDay(year, month, day);
}

/** The CE date of an axis day. */
export function ceDateOf(day: number): DayBucket {
  return day < CE_SWITCH_DAY ? dayToJulian(day) : dayToGregorian(day);
}

/** The CE bucket of the given precision that contains an axis day. */
export function ceBucketOf(day: number, precision: Precision): Bucket {
  return truncate(ceDateOf(day), precision);
}

/** First axis day of a CE bucket. */
export function ceStartDay(bucket: Bucket): number {
  return startDay(bucket, ceToDay);
}

/** The axis day after the last day of a CE bucket. */
export function ceEndDay(bucket: Bucket): number {
  return endDay(bucket, ceToDay);
}

/** The CE bucket right before this one. */
export function cePreviousBucket(bucket: Bucket): Bucket {
  return ceBucketOf(ceStartDay(bucket) - 1, bucket.precision);
}

/** The CE label of an axis day at a precision (default day): "5 March 1250 CE". */
export function ceLabelOfDay(day: number, precision: Precision = 'day'): string {
  return formatBucket(ceBucketOf(day, precision));
}
