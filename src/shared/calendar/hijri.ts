import { dayRangeWindow } from './axis';
import { endDay, startDay } from './bucket';
import { ceBucketOf } from './ce-display';
import { floorDiv, mod } from './day-number';
import { elapsedDays } from './elapsed-days';
import type { YearLengths } from './elapsed-days';
import { CalendarError } from './errors';
import { formatBucket } from './format-bucket';
import { MAX_YEAR } from './types';
import type { AxisWindow, Bucket, CalendarPlugin, DayBucket, ValidationResult } from './types';

/**
 * The Hijri calendar (plan section 5.3): the arithmetic (tabular) variant with the civil epoch.
 * 1 Muharram 1 AH is Julian 16 July 622 (Gregorian 19 July 622) and years follow the 30-year
 * cycle with leap years at 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, and 29. Odd months have 30 days,
 * even months 29, and the twelfth month has 30 in a leap year. Umm al-Qura tables are not used.
 *
 * The plug-in maps a Hijri bucket to its arithmetic span widened by a day tolerance, because real
 * months began with a sighting that can differ from the arithmetic day. Change the variant or
 * `HIJRI_DAY_TOLERANCE` and you must bump `HIJRI_POLICY_VERSION`.
 */
export const HIJRI_POLICY_VERSION = 'hijri-v1';

/** Days either side of the arithmetic span that a Hijri date may fall in (policy `hijri-v1`). */
export const HIJRI_DAY_TOLERANCE = 2;

/** Axis day number of 1 Muharram 1 AH: 1970-01-01 is 492,148 days after Gregorian 622-07-19. */
const HIJRI_EPOCH_DAY = -492_148;
const DAYS_IN_COMMON_YEAR = 354;
/** Hijri leap years repeat every 30 years. */
const HIJRI_CYCLE_YEARS = 30;

export const HIJRI_MONTH_NAMES = [
  'Muḥarram',
  'Ṣafar',
  'Rabīʿ I',
  'Rabīʿ II',
  'Jumādā I',
  'Jumādā II',
  'Rajab',
  'Shaʿbān',
  'Ramaḍān',
  'Shawwāl',
  'Dhū al-Qaʿdah',
  'Dhū al-Ḥijjah',
] as const;

export function isHijriLeapYear(year: number): boolean {
  return mod(11 * year + 14, 30) < 11;
}

export function hijriMonthLength(year: number, month: number): number {
  if (month === 12) {
    return isHijriLeapYear(year) ? 30 : 29;
  }
  return month % 2 === 1 ? 30 : 29;
}

/** Days from 1 Muharram of the year to the first day of the month. */
function daysBeforeMonth(month: number): number {
  return 29 * (month - 1) + floorDiv(month, 2);
}

/** Days from 1 Muharram 1 AH to 1 Muharram of the year. */
function daysBeforeYear(year: number): number {
  return (year - 1) * DAYS_IN_COMMON_YEAR + floorDiv(11 * year + 3, 30);
}

export function hijriToDay(year: number, month: number, day: number): number {
  return HIJRI_EPOCH_DAY + daysBeforeYear(year) + daysBeforeMonth(month) + day - 1;
}

const YEAR_LENGTHS: YearLengths = {
  id: 'hijri',
  toDay: hijriToDay,
  cycleYears: HIJRI_CYCLE_YEARS,
  maxYears: MAX_YEAR - 1,
};

/** The Hijri date of an axis day. Throws `CalendarError` before 1 Muharram 1 AH. */
export function dayToHijri(dayNumber: number): DayBucket {
  const sinceEpoch = dayNumber - HIJRI_EPOCH_DAY;
  if (sinceEpoch < 0) {
    throw new CalendarError('Hijri numbering starts at 1 Muḥarram 1 AH');
  }
  // A 30-year cycle is 10631 days; 10646 shifts the count so each year starts on its own day.
  const year = floorDiv(30 * sinceEpoch + 10_646, 10_631);
  const dayOfYear = sinceEpoch - daysBeforeYear(year);
  // Two months span 59 days (30 + 29), so doubling the day of the year gives the month.
  const month = Math.min(12, floorDiv(2 * dayOfYear, 59) + 1);
  return { precision: 'day', year, month, day: dayOfYear - daysBeforeMonth(month) + 1 };
}

/** The bucket's axis days widened by `toleranceDays`: `[first, end)`. The bucket must be valid. */
function widenedDays(bucket: Bucket, toleranceDays: number): { first: number; end: number } {
  return {
    first: startDay(bucket, hijriToDay) - toleranceDays,
    end: endDay(bucket, hijriToDay) + toleranceDays,
  };
}

/**
 * The bucket's arithmetic span widened by `toleranceDays` at both ends: `[start - n, end + n)`.
 * The bucket must already be valid. The plug-in's `toAxis` uses the policy tolerance; the
 * "intercalation uncertain" date (`normalizeDate`) uses the author's larger one.
 */
export function hijriWindow(bucket: Bucket, toleranceDays: number): AxisWindow {
  const { first, end } = widenedDays(bucket, toleranceDays);
  return dayRangeWindow(first, end);
}

/** The Hijri date in its own words, era always shown: "12 Rabīʿ I 3 AH", "Shawwāl 3 AH", "3 AH". */
export function hijriLabel(bucket: Bucket): string {
  const year = `${String(bucket.year)} AH`;
  if (bucket.precision === 'year') {
    return year;
  }
  const month = HIJRI_MONTH_NAMES[bucket.month - 1] ?? 'Month ' + String(bucket.month);
  return bucket.precision === 'month'
    ? `${month} ${year}`
    : `${String(bucket.day)} ${month} ${year}`;
}

function validate(bucket: Bucket): ValidationResult {
  if (!Number.isInteger(bucket.year) || bucket.year > MAX_YEAR) {
    return { ok: false, reason: `Year must be a whole number up to ${String(MAX_YEAR)}` };
  }
  if (bucket.year < 1) {
    return { ok: false, reason: 'A Hijri year is at least 1' };
  }
  if (bucket.precision === 'year') {
    return { ok: true };
  }
  if (!Number.isInteger(bucket.month) || bucket.month < 1 || bucket.month > 12) {
    return { ok: false, reason: 'Month must be a whole number from 1 to 12' };
  }
  if (bucket.precision === 'month') {
    return { ok: true };
  }
  const length = hijriMonthLength(bucket.year, bucket.month);
  if (!Number.isInteger(bucket.day) || bucket.day < 1 || bucket.day > length) {
    return {
      ok: false,
      reason: `Day must be a whole number from 1 to ${String(length)} for ${hijriLabel({ ...bucket, precision: 'month' })}`,
    };
  }
  return { ok: true };
}

function assertValid(bucket: Bucket): void {
  const check = validate(bucket);
  if (!check.ok) {
    throw new CalendarError(`hijri: ${check.reason}`);
  }
}

function toAxis(bucket: Bucket): AxisWindow {
  assertValid(bucket);
  return hijriWindow(bucket, HIJRI_DAY_TOLERANCE);
}

export const hijri: CalendarPlugin = {
  id: 'hijri',
  policyVersion: HIJRI_POLICY_VERSION,
  validate,
  toAxis,
  fromDay: dayToHijri,
  label: hijriLabel,
  yearKind: 'lunar',
  maxElapsedYears: YEAR_LENGTHS.maxYears,
  // Each of the two dates may be off by the sighting tolerance, so the span is off by twice that.
  minElapsed: (years) =>
    Math.max(0, elapsedDays(YEAR_LENGTHS, years).min - 2 * HIJRI_DAY_TOLERANCE),
  maxElapsed: (years) => elapsedDays(YEAR_LENGTHS, years).max + 2 * HIJRI_DAY_TOLERANCE,
};

/**
 * The CE words for a widened Hijri span, which is at least five days long, so its first and last
 * CE buckets always differ: "624–625 CE" for years, "A – B" for months and days.
 */
function ceSpan(first: Bucket, last: Bucket): string {
  if (first.precision === 'year') {
    return `${String(first.year)}–${formatBucket(last)}`;
  }
  return `${formatBucket(first)} – ${formatBucket(last)}`;
}

/**
 * The Hijri label with its CE equivalent: "3 AH (624–625 CE)" or
 * "Shawwāl 3 AH (March 625 CE – April 625 CE)".
 * The CE part covers the widened window (`toAxis`), so it is never narrower than what the
 * engine allows: the CE buckets of its first and last days, in the CE convention. Throws
 * `CalendarError` for an invalid bucket.
 */
export function hijriDualLabel(bucket: Bucket): string {
  assertValid(bucket);
  const { first, end } = widenedDays(bucket, HIJRI_DAY_TOLERANCE);
  const span = ceSpan(ceBucketOf(first, bucket.precision), ceBucketOf(end - 1, bucket.precision));
  return `${hijriLabel(bucket)} (${span})`;
}
