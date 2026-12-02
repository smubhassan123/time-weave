/** Public entry point of the calendar module. See README.md for the API. */
export { AXIS_POLICY_ID, exactInstant, validateWindow } from './axis';
export { getCalendar, isCalendarId } from './calendars';
export { CE_LEGEND, ceLabelOfDay } from './ce-display';
export { CalendarError } from './errors';
export { HIJRI_DAY_TOLERANCE, hijriDualLabel } from './hijri';
export { labelWindow } from './labels';
export { endedOn, labelNormalizedDate, normalizeDate } from './normalize';
export type { DateFields, DateInput, NormalizedDate } from './normalize';
export { axisTicks } from './ticks';
export type { AxisTick } from './ticks';
export { CALENDAR_IDS, MAX_YEAR, MIN_YEAR } from './types';
export type {
  AxisWindow,
  Bucket,
  CalendarId,
  CalendarPlugin,
  DayBucket,
  MonthBucket,
  Precision,
  ValidationResult,
  YearBucket,
} from './types';
