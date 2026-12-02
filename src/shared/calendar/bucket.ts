import type { Bucket, DayBucket, MonthBucket, Precision, YearBucket } from './types';

/** Converts a year, month, and day of one calendar to an axis day number. */
export type ToDay = (year: number, month: number, day: number) => number;

/** The year or month bucket that follows this one. */
export function nextBucket(bucket: YearBucket): YearBucket;
export function nextBucket(bucket: MonthBucket): MonthBucket;
export function nextBucket(bucket: YearBucket | MonthBucket): YearBucket | MonthBucket;
export function nextBucket(bucket: YearBucket | MonthBucket): YearBucket | MonthBucket {
  if (bucket.precision === 'year') {
    return { precision: 'year', year: bucket.year + 1 };
  }
  if (bucket.month === 12) {
    return { precision: 'month', year: bucket.year + 1, month: 1 };
  }
  return { precision: 'month', year: bucket.year, month: bucket.month + 1 };
}

/** The first axis day of the bucket. */
export function startDay(bucket: Bucket, toDay: ToDay): number {
  if (bucket.precision === 'year') {
    return toDay(bucket.year, 1, 1);
  }
  if (bucket.precision === 'month') {
    return toDay(bucket.year, bucket.month, 1);
  }
  return toDay(bucket.year, bucket.month, bucket.day);
}

/** The axis day after the bucket's last day: the exclusive end. */
export function endDay(bucket: Bucket, toDay: ToDay): number {
  if (bucket.precision === 'day') {
    return startDay(bucket, toDay) + 1;
  }
  return startDay(nextBucket(bucket), toDay);
}

/** The bucket of the given precision that contains a calendar day. */
export function truncate(date: DayBucket, precision: Precision): Bucket {
  if (precision === 'year') {
    return { precision, year: date.year };
  }
  if (precision === 'month') {
    return { precision, year: date.year, month: date.month };
  }
  return date;
}
