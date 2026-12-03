import { SECONDS_PER_DAY } from '@/shared/calendar';
import { ZOOM_MAX } from '@/shared/model';
import {
  addRational,
  compareRational,
  formatRational,
  negateRational,
  parseRational,
} from '@/shared/timing';
import type { Rational } from '@/shared/timing';

/** Pixels of canvas above the first moment and below the last, room for open bands to run out. */
export const EDGE_PADDING = 56;
/** The height the content of a weave is fitted to when the reader has not chosen a zoom. */
export const FIT_HEIGHT = 2000;
/** A link's window is fitted to about a screen of this height before the screen is measured. */
export const WINDOW_HEIGHT = 640;
/** A year of the calendar, in whole seconds (365.2425 days), for the words that name a zoom. */
const SECONDS_PER_YEAR = 31_556_952n;
/** The widest view (zoom 0) is this many seconds to a pixel, and each level closes in by 10000/10475. */
const WIDEST_SECONDS_PER_PIXEL = 8_000_000n;
const LEVEL_NUMERATOR = 10_000n;
const LEVEL_DENOMINATOR = 10_475n;
/** A time is a whole number of thousandths of a pixel, so no step but the last one rounds. */
const MILLI = 1000n;
const MIN_SPAN: Rational = parseRational(String(SECONDS_PER_DAY));

/** The seconds to a pixel of every level, worked out once: levels are asked for on every frame. */
const SECONDS_PER_PIXEL: readonly bigint[] = Array.from(
  { length: ZOOM_MAX + 1 },
  (_, level) =>
    (WIDEST_SECONDS_PER_PIXEL * LEVEL_NUMERATOR ** BigInt(level)) /
    LEVEL_DENOMINATOR ** BigInt(level),
);

/**
 * Seconds to one pixel at a zoom level, a whole number. The levels are geometric (each is
 * 10000/10475 of the one before, which is about 100 times closer over `ZOOM_MAX` levels) and
 * the arithmetic is on integers, so a level means the same scale on every machine. The scale
 * depends on the level and on nothing else: adding a life to a weave moves no one's events.
 */
export function secondsPerPixel(zoom: number): bigint {
  const level = Math.min(Math.max(Math.round(zoom), 0), ZOOM_MAX);
  return SECONDS_PER_PIXEL[level] ?? WIDEST_SECONDS_PER_PIXEL;
}

/** The axis value at `top` and at `bottom` of what a weave shows, as exact decimal strings. */
export interface TimeScale {
  /** The zoom level and its whole seconds to a pixel. */
  readonly zoom: number;
  readonly secondsPerPixel: bigint;
  /** The axis values at the top and the bottom of the content (not of the padding). */
  readonly first: string;
  readonly last: string;
  /** The height of the whole canvas, in pixels. */
  readonly height: number;
  /** The pixel of an axis value (a canonical decimal string), from the top of the canvas. */
  readonly toPx: (value: string) => number;
  /** The axis value at a pixel from the top of the canvas (a scroll position), as an exact decimal. */
  readonly atPx: (pixels: number) => string;
}

/** `floor(num / den)` for a positive `den`. */
function floorDivide(num: bigint, den: bigint): bigint {
  const quotient = num / den;
  return num % den !== 0n && num < 0n ? quotient - 1n : quotient;
}

/**
 * The one time scale of a weave (plan 1.5, invariant 4): every thread, band, and tick is placed
 * with it. A value is at `(value / secondsPerPixel)` pixels from a fixed origin, the axis zero,
 * which no selection moves, and the canvas only starts at the padding above its first moment.
 * Everything is exact (`bigint`) until the last step, which rounds down to a thousandth of a
 * pixel, so the same value is always at the same pixel and a pixel always names the same time.
 */
export function createScale(zoom: number, values: readonly string[]): TimeScale {
  const perPixel = secondsPerPixel(zoom);
  const parsed = values.map(parseRational);
  const [head = parseRational('0')] = parsed;
  const lowest = parsed.reduce(
    (low, value) => (compareRational(value, low) < 0 ? value : low),
    head,
  );
  const highest = parsed.reduce(
    (high, value) => (compareRational(value, high) > 0 ? value : high),
    head,
  );
  const bottom =
    compareRational(addRational(highest, negateRational(lowest)), MIN_SPAN) < 0
      ? addRational(lowest, MIN_SPAN)
      : highest;

  // Thousandths of a pixel from the axis zero: exact for the value, then one floor.
  const milliOf = (value: Rational): bigint => floorDivide(value.num * MILLI, value.den * perPixel);
  const topMilli = milliOf(lowest) - BigInt(EDGE_PADDING) * MILLI;
  const toPixels = (value: Rational): number => Number(milliOf(value) - topMilli) / Number(MILLI);

  return {
    zoom,
    secondsPerPixel: perPixel,
    first: formatRational(lowest),
    last: formatRational(bottom),
    height: toPixels(bottom) + EDGE_PADDING,
    toPx: (value) => toPixels(parseRational(value)),
    atPx: (pixels) =>
      formatRational({
        num: (BigInt(Math.round(pixels * Number(MILLI))) + topMilli) * perPixel,
        den: MILLI,
      }),
  };
}

/**
 * The highest zoom level at which a stretch of time is no taller than `pixels`, or 0 when even
 * the widest view is taller. Used to fit a weave, or the window of a link, to the screen.
 */
export function zoomToFit(first: string, last: string, pixels: number): number {
  const span = addRational(parseRational(last), negateRational(parseRational(first)));
  for (let level = ZOOM_MAX; level > 0; level -= 1) {
    if (span.num <= BigInt(pixels) * secondsPerPixel(level) * span.den) {
      return level;
    }
  }
  return 0;
}

/** How much time a screen of `pixels` holds at a zoom level: years from two years up, else months. */
export function viewSpan(
  zoom: number,
  pixels: number,
): { unit: 'years' | 'months'; count: number } {
  const seconds = secondsPerPixel(zoom) * BigInt(Math.round(pixels));
  const years = (seconds + SECONDS_PER_YEAR / 2n) / SECONDS_PER_YEAR;
  if (years >= 2n) {
    return { unit: 'years', count: Number(years) };
  }
  const months = (seconds * 12n + SECONDS_PER_YEAR / 2n) / SECONDS_PER_YEAR;
  return { unit: 'months', count: Math.max(1, Number(months)) };
}
