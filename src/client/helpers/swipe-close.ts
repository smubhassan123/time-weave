/** A drag down further than this share of the sheet's height closes it. */
export const CLOSE_SHARE = 0.25;
/** A flick faster than this, in pixels per millisecond, closes it, once it has gone a little way. */
export const FLICK_SPEED = 0.5;
/** The least a flick has to travel, in pixels, so that a twitch of the thumb does not close it. */
export const FLICK_DISTANCE = 24;

/**
 * Whether letting go of a sheet that has been dragged down closes it: it went further than a
 * quarter of its height, or it was flicked. Anything less springs back.
 */
export function shouldCloseSheet({
  distance,
  height,
  speed,
}: {
  /** How far down it was dragged, in pixels. */
  readonly distance: number;
  /** The sheet's height, in pixels. */
  readonly height: number;
  /** How fast the finger was moving down when it lifted, in pixels per millisecond. */
  readonly speed: number;
}): boolean {
  return distance > height * CLOSE_SHARE || (speed > FLICK_SPEED && distance > FLICK_DISTANCE);
}
