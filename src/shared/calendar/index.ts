/** Public entry point of the calendar module. See README.md for the API. */
export { AXIS_POLICY_ID, exactInstant, startOfDay, validateWindow } from './axis';
export { getCalendar, isCalendarId } from './calendars';
export { CE_LEGEND, ceLabelOfDay } from './ce-display';
export { ageLabel, ageYears, elapsedToYears, yearCountEnvelope } from './elapsed';
export type { YearCountForm, YearRange } from './elapsed';
export { CalendarError } from './errors';
export { HIJRI_DAY_TOLERANCE, hijriDualLabel } from './hijri';
export { exactInstantOnDay } from './instant';
export { monthNames } from './month-names';
export {
  aboutYearsLabel,
  afterVerb,
  isOneDay,
  labelHijriWindow,
  labelDateYears,
  labelEventYears,
  labelDates,
  labelWindow,
  labelYearEdges,
  labelYears,
} from './labels';
export type { DateWords } from './labels';
export { endedOn, labelNormalizedDate, normalizeDate } from './normalize';
export type { DateFields, DateInput, NormalizedDate } from './normalize';
export { axisTicks, hijriTicks } from './ticks';
export type { AxisTick } from './ticks';
export { CALENDAR_IDS, MAX_YEAR, MIN_YEAR, SECONDS_PER_DAY } from './types';
export { NORMALIZER_VERSION } from './version';
export { readYear, readYearRange } from './year-window';
export type { BareEra, NamedYear, YearRangeProblems } from './year-window';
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
  YearKind,
} from './types';
