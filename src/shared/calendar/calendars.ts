import { dayRangeWindow } from './axis';
import { endDay, startDay } from './bucket';
import type { ToDay } from './bucket';
import {
  daysInMonth,
  dayToGregorian,
  dayToJulian,
  gregorianToDay,
  isGregorianLeapYear,
  isJulianLeapYear,
  julianToDay,
} from './day-number';
import { CalendarError } from './errors';
import { formatBucket } from './format-bucket';
import { CALENDAR_IDS } from './types';
import type { Bucket, CalendarId, CalendarPlugin, DayBucket, ValidationResult } from './types';

/** Supported astronomical years, in every calendar: -9999 (10000 BCE) to 9999 CE. */
export const MIN_YEAR = -9999;
export const MAX_YEAR = 9999;

const OK: ValidationResult = { ok: true };

function invalid(reason: string): ValidationResult {
  return { ok: false, reason };
}

interface SolarRules {
  readonly id: CalendarId;
  readonly policyVersion: string;
  readonly isLeapYear: (year: number) => boolean;
  readonly toDay: ToDay;
  readonly fromDay: (day: number) => DayBucket;
}

/** Gregorian and Julian differ only in their leap rule and day-number algorithm. */
function solarCalendar(rules: SolarRules): CalendarPlugin {
  const { toDay } = rules;

  function validate(bucket: Bucket): ValidationResult {
    if (!Number.isInteger(bucket.year) || bucket.year < MIN_YEAR || bucket.year > MAX_YEAR) {
      return invalid(`Year must be a whole number from ${String(MIN_YEAR)} to ${String(MAX_YEAR)}`);
    }
    if (bucket.precision === 'year') {
      return OK;
    }
    if (!Number.isInteger(bucket.month) || bucket.month < 1 || bucket.month > 12) {
      return invalid('Month must be a whole number from 1 to 12');
    }
    if (bucket.precision === 'month') {
      return OK;
    }
    const length = daysInMonth(bucket.month, rules.isLeapYear(bucket.year));
    if (!Number.isInteger(bucket.day) || bucket.day < 1 || bucket.day > length) {
      return invalid(
        `Day must be a whole number from 1 to ${String(length)} for ${formatBucket({ ...bucket, precision: 'month' })}`,
      );
    }
    return OK;
  }

  return {
    id: rules.id,
    policyVersion: rules.policyVersion,
    validate,
    toAxis(bucket) {
      const check = validate(bucket);
      if (!check.ok) {
        throw new CalendarError(`${rules.id}: ${check.reason}`);
      }
      return dayRangeWindow(startDay(bucket, toDay), endDay(bucket, toDay));
    },
    fromDay: rules.fromDay,
    label: formatBucket,
  };
}

const gregorian = solarCalendar({
  id: 'gregorian',
  policyVersion: 'gregorian-v1',
  isLeapYear: isGregorianLeapYear,
  toDay: gregorianToDay,
  fromDay: dayToGregorian,
});

const julian = solarCalendar({
  id: 'julian',
  policyVersion: 'julian-v1',
  isLeapYear: isJulianLeapYear,
  toDay: julianToDay,
  fromDay: dayToJulian,
});

/** The registry. Adding a calendar means one entry here and its id in `CALENDAR_IDS`. */
const CALENDARS: Record<CalendarId, CalendarPlugin> = { gregorian, julian };

export function isCalendarId(id: string): id is CalendarId {
  return (CALENDAR_IDS as readonly string[]).includes(id);
}

export function getCalendar(id: CalendarId): CalendarPlugin {
  return CALENDARS[id];
}
