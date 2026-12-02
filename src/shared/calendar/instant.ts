import { ceilDay, dayToAxisValue, exactInstant, floorDay } from './axis';
import { getCalendar } from './calendars';
import { CalendarError } from './errors';
import { SECONDS_PER_DAY } from './types';
import type { AxisWindow, CalendarId, DayBucket } from './types';

/**
 * The exact instant `[t, t]` at `secondOfDay` (0 to 86399) of a calendar day, for a date given at
 * instant precision (plan section 5.4). Only a day that is exactly one axis day has an instant:
 * a Hijri day is widened by the sighting tolerance, so it throws `CalendarError`, as does an
 * invalid day or second.
 */
export function exactInstantOnDay(
  calendarId: CalendarId,
  date: DayBucket,
  secondOfDay: number,
): AxisWindow {
  if (!Number.isInteger(secondOfDay) || secondOfDay < 0 || secondOfDay >= SECONDS_PER_DAY) {
    throw new CalendarError(
      `Second of day must be a whole number from 0 to ${String(SECONDS_PER_DAY - 1)}`,
    );
  }
  const { lower, upper } = getCalendar(calendarId).toAxis(date);
  if (lower === null || upper === null) {
    throw new CalendarError(`${calendarId}: a day has both bounds`);
  }
  const day = floorDay(lower);
  if (ceilDay(upper) - day !== 1) {
    throw new CalendarError(`${calendarId}: a day of this calendar is not an exact day`);
  }
  return exactInstant((BigInt(dayToAxisValue(day)) + BigInt(secondOfDay)).toString());
}
