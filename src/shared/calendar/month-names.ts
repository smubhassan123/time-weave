import { SOLAR_MONTH_NAMES } from './format-bucket';
import { HIJRI_MONTH_NAMES } from './hijri';
import type { CalendarId } from './types';

/**
 * The twelve month names of a calendar, in order, as its labels write them ("Ramaḍān",
 * "March"). Gregorian and Julian share their names.
 */
export function monthNames(calendar: CalendarId): readonly string[] {
  return calendar === 'hijri' ? HIJRI_MONTH_NAMES : SOLAR_MONTH_NAMES;
}
