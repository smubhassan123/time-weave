import { CalendarError } from './errors';
import type { DayBucket } from './types';

/**
 * Day-number algorithms for the proleptic Gregorian and Julian calendars. A day number counts
 * days since 1970-01-01 (proleptic Gregorian), the axis epoch of ADR 0003. Years are
 * astronomical. Everything is integer arithmetic with floor division: no `Date`, no fractions.
 *
 * Both algorithms count in March-based years, so a leap day is the last day of its year
 * (after Howard Hinnant's `days_from_civil` and `civil_from_days`, adapted to the Julian rule).
 */

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** Days from 0000-03-01 to 1970-01-01 in the proleptic Gregorian calendar. */
const GREGORIAN_EPOCH_SHIFT = 719_468;
/** Days from Julian 0000-03-01 to Julian 1969-12-19, which is Gregorian 1970-01-01. */
const JULIAN_EPOCH_SHIFT = 719_470;

const GREGORIAN_ERA_DAYS = 146_097;
const JULIAN_ERA_DAYS = 1461;

export function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}

export function mod(a: number, b: number): number {
  return a - b * floorDiv(a, b);
}

export function isGregorianLeapYear(year: number): boolean {
  return mod(year, 4) === 0 && (mod(year, 100) !== 0 || mod(year, 400) === 0);
}

export function isJulianLeapYear(year: number): boolean {
  return mod(year, 4) === 0;
}

export function daysInMonth(month: number, leapYear: boolean): number {
  const days = DAYS_IN_MONTH[month - 1];
  if (days === undefined) {
    throw new CalendarError(`Month out of range: ${String(month)}`);
  }
  return month === 2 && leapYear ? 29 : days;
}

/** Position of a day inside a March-based year: 0 is 1 March. */
function dayOfMarchYear(marchMonth: number, day: number): number {
  return floorDiv(153 * marchMonth + 2, 5) + day - 1;
}

function marchMonthOf(month: number): number {
  return month > 2 ? month - 3 : month + 9;
}

/** The month, day, and year shift back from a March-based position. */
function dateFromMarchYear(yearOfEra: number, eraStartYear: number, dayInYear: number): DayBucket {
  const marchMonth = floorDiv(5 * dayInYear + 2, 153);
  const day = dayInYear - floorDiv(153 * marchMonth + 2, 5) + 1;
  const month = marchMonth < 10 ? marchMonth + 3 : marchMonth - 9;
  const year = yearOfEra + eraStartYear + (month <= 2 ? 1 : 0);
  return { precision: 'day', year, month, day };
}

export function gregorianToDay(year: number, month: number, day: number): number {
  const marchYear = month <= 2 ? year - 1 : year;
  const era = floorDiv(marchYear, 400);
  const yearOfEra = marchYear - era * 400;
  const dayOfYear = dayOfMarchYear(marchMonthOf(month), day);
  const dayOfEra = yearOfEra * 365 + floorDiv(yearOfEra, 4) - floorDiv(yearOfEra, 100) + dayOfYear;
  return era * GREGORIAN_ERA_DAYS + dayOfEra - GREGORIAN_EPOCH_SHIFT;
}

export function dayToGregorian(dayNumber: number): DayBucket {
  const shifted = dayNumber + GREGORIAN_EPOCH_SHIFT;
  const era = floorDiv(shifted, GREGORIAN_ERA_DAYS);
  const dayOfEra = shifted - era * GREGORIAN_ERA_DAYS;
  const yearOfEra = floorDiv(
    dayOfEra - floorDiv(dayOfEra, 1460) + floorDiv(dayOfEra, 36_524) - floorDiv(dayOfEra, 146_096),
    365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + floorDiv(yearOfEra, 4) - floorDiv(yearOfEra, 100));
  return dateFromMarchYear(yearOfEra, era * 400, dayOfYear);
}

export function julianToDay(year: number, month: number, day: number): number {
  const marchYear = month <= 2 ? year - 1 : year;
  const era = floorDiv(marchYear, 4);
  const yearOfEra = marchYear - era * 4;
  const dayOfEra = yearOfEra * 365 + dayOfMarchYear(marchMonthOf(month), day);
  return era * JULIAN_ERA_DAYS + dayOfEra - JULIAN_EPOCH_SHIFT;
}

export function dayToJulian(dayNumber: number): DayBucket {
  const shifted = dayNumber + JULIAN_EPOCH_SHIFT;
  const era = floorDiv(shifted, JULIAN_ERA_DAYS);
  const dayOfEra = shifted - era * JULIAN_ERA_DAYS;
  const yearOfEra = floorDiv(dayOfEra - floorDiv(dayOfEra, 1460), 365);
  return dateFromMarchYear(yearOfEra, era * 4, dayOfEra - yearOfEra * 365);
}
