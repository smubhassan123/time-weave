import type { Bucket } from './types';

export const SOLAR_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Astronomical year 0 is "1 BCE" and -1 is "2 BCE". The era is always shown. */
function yearLabel(year: number): string {
  return year >= 1 ? `${String(year)} CE` : `${String(1 - year)} BCE`;
}

/**
 * English label of a solar-calendar bucket: "5 March 1250 CE", "March 1250 CE", "1250 CE".
 * The same words serve Gregorian and Julian dates, so the label does not say which calendar.
 */
export function formatBucket(bucket: Bucket): string {
  if (bucket.precision === 'year') {
    return yearLabel(bucket.year);
  }
  const month = SOLAR_MONTH_NAMES[bucket.month - 1] ?? 'Month ' + String(bucket.month);
  if (bucket.precision === 'month') {
    return `${month} ${yearLabel(bucket.year)}`;
  }
  return `${String(bucket.day)} ${month} ${yearLabel(bucket.year)}`;
}
