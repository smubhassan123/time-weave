import { compareAxisValues, floorDay, isDayStart, validateWindow } from './axis';
import { ceBucketOf, ceEndDay, cePreviousBucket, ceStartDay } from './ce-display';
import { CalendarError } from './errors';
import { formatBucket } from './format-bucket';
import type { AxisWindow, Bucket, Precision } from './types';

/** Where an axis value falls among the CE buckets of a display precision. */
interface Placement {
  readonly bucket: Bucket;
  /** The value is exactly the first instant of its bucket. */
  readonly atStart: boolean;
}

function place(value: string, precision: Precision): Placement {
  const bucket = ceBucketOf(floorDay(value), precision);
  return { bucket, atStart: isDayStart(value) && ceStartDay(bucket) === floorDay(value) };
}

/**
 * The words for a possible-time window at a display precision (plan section 10.3, in the
 * CE convention). Every label is at least as wide as the window: a bound that does not sit
 * on a bucket boundary is rounded outward, and a label never names a midpoint.
 *
 * - exact singleton: the date, "5 March 1250 CE"
 * - one bucket: "In March 1250 CE"
 * - bounded: "Sometime between 1 March 1250 CE and 5 March 1250 CE"
 * - lower only: "After 4 March 1250 CE" (exclusive, on a boundary) or "On or after ..."
 * - upper only: "Before 5 March 1250 CE" (exclusive, on a boundary) or "On or before ..."
 * - no bounds: "Date unknown"
 */
export function labelWindow(window: AxisWindow, precision: Precision): string {
  const check = validateWindow(window);
  if (!check.ok) {
    throw new CalendarError(`Cannot label an invalid window: ${check.reason}`);
  }
  const { lower, upper } = window;
  if (lower === null) {
    if (upper === null) {
      return 'Date unknown';
    }
    const at = place(upper, precision);
    return !window.upperInclusive && at.atStart
      ? `Before ${formatBucket(at.bucket)}`
      : `On or before ${formatBucket(at.bucket)}`;
  }
  if (upper === null) {
    const at = place(lower, precision);
    return !window.lowerInclusive && at.atStart
      ? `After ${formatBucket(cePreviousBucket(at.bucket))}`
      : `On or after ${formatBucket(at.bucket)}`;
  }

  const first = place(lower, precision);
  const last = place(upper, precision);
  if (compareAxisValues(lower, upper) === 0) {
    return formatBucket(first.bucket);
  }
  // `(start of D, start of D+1]` is how "ended on D" is stored (section 5.7): it reads as D.
  const isEndedOn =
    !window.lowerInclusive &&
    first.atStart &&
    window.upperInclusive &&
    last.atStart &&
    ceEndDay(first.bucket) === ceStartDay(last.bucket);
  const lastBucket =
    !window.upperInclusive && last.atStart ? cePreviousBucket(last.bucket) : last.bucket;
  if (isEndedOn || ceStartDay(first.bucket) === ceStartDay(lastBucket)) {
    return `In ${formatBucket(first.bucket)}`;
  }
  return `Sometime between ${formatBucket(first.bucket)} and ${formatBucket(lastBucket)}`;
}
