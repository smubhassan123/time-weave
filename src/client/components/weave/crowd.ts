import { ZOOM_MAX } from '@/shared/model';

import type { PlacedMark, Range } from './layout';
import { secondsPerPixel } from './scale';

/** Beads closer than this many pixels are drawn on top of each other: the view is crowded. */
const CROWDED_GAP = 24;
/** "Spread them out" closes in until the closest two are this far apart, and at least this many levels. */
const SPREAD_GAP = 52;
const MIN_LEVELS_IN = 10;
/** At least this many events close together before the pill is offered. */
const MIN_CROWD = 3;

/** A stretch of the weave where events lie too close to tell apart, and the zoom that spreads them. */
export interface Crowd {
  readonly count: number;
  /** The zoom level at which the closest two are `SPREAD_GAP` pixels apart. */
  readonly zoom: number;
  /** The middle of the crowd, in pixels from the top of the canvas. */
  readonly centerY: number;
}

/** A wide window is a bracket beside the thread, not a bead, so it is no part of a crowd. */
const isBead = (mark: PlacedMark) =>
  !mark.wide && mark.mark.shape !== 'span' && mark.mark.shape !== 'uncertain-span';

/**
 * Looks for a crowd among the beads in the visible stretch `[top, bottom]` of the canvas: three or
 * more events with two of them closer than `CROWDED_GAP` pixels. Events at the very same pixel
 * are not told apart by any zoom within a day, so they do not count as the closest pair.
 */
export function findCrowd(
  marks: readonly PlacedMark[],
  zoom: number,
  view: { readonly top: number; readonly bottom: number },
): Crowd | null {
  if (zoom >= ZOOM_MAX) {
    return null;
  }
  const middles = [
    ...new Map(
      marks.filter(isBead).map((mark) => [mark.eventId, (mark.y0 + mark.y1) / 2] as const),
    ).values(),
  ]
    .filter((y) => y >= view.top && y <= view.bottom)
    .sort((a, b) => a - b);
  const [first] = middles;
  const last = middles[middles.length - 1];
  if (first === undefined || last === undefined || middles.length < MIN_CROWD) {
    return null;
  }
  const gaps = middles
    .slice(1)
    .map((y, index) => y - (middles[index] ?? y))
    .filter((gap) => gap > 0);
  const closest = Math.min(...gaps);
  if (gaps.length === 0 || closest >= CROWDED_GAP) {
    return null;
  }
  const milli = BigInt(Math.floor(closest * 1000));
  let level = Math.min(zoom + MIN_LEVELS_IN, ZOOM_MAX);
  while (
    level < ZOOM_MAX &&
    secondsPerPixel(level) * BigInt(SPREAD_GAP) * 1000n > secondsPerPixel(zoom) * milli
  ) {
    level += 1;
  }
  return { count: middles.length, zoom: level, centerY: (first + last) / 2 };
}

/**
 * Where the pill sits in the scroller, from its top: the CSS of `.crowd` in weave-view.module.css
 * (`top: 96px`, and a pill 44 pixels tall with its padding, which this leaves a margin around).
 */
const POPOVER_TOP_PX = 96;
const POPOVER_HEIGHT_PX = 72;

/**
 * The stretch of the canvas the pill covers at this scroll position. It is fixed over the
 * scroller, so it moves over the canvas as the reader scrolls and cannot be part of the layout,
 * which depends on the zoom alone. It spans the width of the canvas: where along it the pill is
 * depends on the width of the window, which the layout does not know, so this holds back more
 * than the pill covers.
 */
export const crowdBox = (view: { readonly top: number }): Range => ({
  y0: view.top + POPOVER_TOP_PX,
  y1: view.top + POPOVER_TOP_PX + POPOVER_HEIGHT_PX,
});

/** What is left of `items` once those that would lie under `box` (when there is one) are taken out. */
export function clearOf<T>(
  items: readonly T[],
  rangeOf: (item: T) => Range,
  box: Range | null,
): readonly T[] {
  if (box === null) {
    return items;
  }
  return items.filter((item) => {
    const { y0, y1 } = rangeOf(item);
    return y1 <= box.y0 || y0 >= box.y1;
  });
}
