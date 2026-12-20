/** A scroll of less than this many pixels is a tremor of the finger or of the page settling, not a direction. */
export const BAR_MIN_MOVE = 4;

/** Within this many pixels of the end of the page the bar stays on screen, so the last turn is always at hand. */
export const BAR_END_ZONE = 160;

/**
 * Whether a bar fixed to the screen's edge is out of sight after the page scrolled, for a reading
 * bar that slides away while the reader scrolls down and comes back on any scroll up.
 *
 * - `hidden`: whether it was hidden before this scroll.
 * - `moved`: how far the page moved, positive scrolling down and negative scrolling up.
 * - `top` and `max`: where the page is, and the furthest it can go (its height less the screen's).
 *
 * The bar is shown near the end of the page, and on a page too short to scroll (`max` is then
 * within the end zone from the start). Elsewhere a scroll up shows it, a scroll down hides it,
 * and a movement under {@link BAR_MIN_MOVE} leaves it as it was.
 */
export function barHiddenAfterScroll(
  hidden: boolean,
  moved: number,
  { top, max }: { readonly top: number; readonly max: number },
): boolean {
  if (max - top <= BAR_END_ZONE) {
    return false;
  }
  if (Math.abs(moved) < BAR_MIN_MOVE) {
    return hidden;
  }
  return moved > 0;
}
