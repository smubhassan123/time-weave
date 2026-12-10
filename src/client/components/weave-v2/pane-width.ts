/**
 * The sizes of weave v2's event pane and the canvas beside it (M88, design 1b), in pixels. The
 * pane starts at `clamp(300px, 28vw, 360px)` (its stylesheet says so) and is moved by the bar
 * between the two.
 */

/** The least the pane keeps. */
export const PANE_MIN = 240;
/** The canvas keeps this much of its drawing, then scrolls sideways when the pane takes more. */
export const CANVAS_MIN = 520;
/** The least of the canvas itself that is left in sight, whatever the pane takes. */
export const CANVAS_ROOM = 200;
/** The bar between the canvas and the pane. */
export const BAR = 12;
/** What a left or right arrow key moves the bar by. */
export const PANE_STEP = 24;

/** The widest the pane can be in a row `total` wide, and never under its own least. */
export const paneMax = (total: number): number => Math.max(PANE_MIN, total - CANVAS_ROOM - BAR);

/** A pane width held between its least and the most the row leaves it, in whole pixels. */
export function clampPaneWidth(width: number, total: number): number {
  return Math.round(Math.min(Math.max(width, PANE_MIN), paneMax(total)));
}
