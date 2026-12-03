import { SECONDS_PER_DAY } from '@/shared/calendar';
import {
  addRational,
  compareRational,
  divideRational,
  formatRational,
  negateRational,
  parseRational,
} from '@/shared/timing';
import type { Rational } from '@/shared/timing';

/** Pixels of canvas above the first moment and below the last, room for open bands to run out. */
export const EDGE_PADDING = 56;
/** Pixels from the first moment to the last. */
const CONTENT_HEIGHT = 2000;
/** A selection that spans less than a day (or one instant) is drawn over a day. */
const MIN_SPAN: Rational = parseRational(String(SECONDS_PER_DAY));
/** Pixels are kept to a thousandth, so the last step is the only one that is not exact. */
const MILLI = 1000n;

/**
 * The one time scale of a weave (plan 1.5, invariant 4): every thread, band, and tick is placed
 * with it. It maps an exact axis value to a pixel from the top of the canvas, with whole seconds
 * per pixel and exact arithmetic until the very last step, so the same value is always at the
 * same pixel and nothing drifts with the number of lives.
 */
export interface TimeScale {
  /** The axis values at the top and the bottom of the content (not of the padding). */
  readonly first: string;
  readonly last: string;
  readonly secondsPerPixel: bigint;
  /** The height of the whole canvas, in pixels. */
  readonly height: number;
  /** The pixel of an axis value (a canonical decimal string). */
  readonly toPx: (value: string) => number;
}

const toNumber = (pixels: Rational): number =>
  Number((pixels.num * MILLI) / pixels.den) / Number(MILLI);

function ceilDivide(value: Rational, divisor: bigint): bigint {
  const quotient = value.num / (value.den * divisor);
  return value.num % (value.den * divisor) === 0n ? quotient : quotient + 1n;
}

/** A scale that fits every one of these axis values, with the same scale for all of them. */
export function createScale(values: readonly string[]): TimeScale {
  const parsed = values.map((value) => ({ value, rational: parseRational(value) }));
  const [head] = parsed;
  const lowest = parsed.reduce(
    (low, candidate) => (compareRational(candidate.rational, low.rational) < 0 ? candidate : low),
    head ?? { value: '0', rational: parseRational('0') },
  );
  const highest = parsed.reduce(
    (high, candidate) =>
      compareRational(candidate.rational, high.rational) > 0 ? candidate : high,
    head ?? { value: '0', rational: parseRational('0') },
  );
  const span = addRational(highest.rational, negateRational(lowest.rational));
  const shown = compareRational(span, MIN_SPAN) < 0 ? MIN_SPAN : span;
  const secondsPerPixel = ceilDivide(shown, BigInt(CONTENT_HEIGHT));
  const bottom = addRational(lowest.rational, shown);
  const toPixels = (value: Rational): number =>
    EDGE_PADDING +
    toNumber(divideRational(addRational(value, negateRational(lowest.rational)), secondsPerPixel));
  return {
    first: lowest.value,
    last: formatRational(bottom),
    secondsPerPixel,
    height: toPixels(bottom) + EDGE_PADDING,
    toPx: (value) => toPixels(parseRational(value)),
  };
}
