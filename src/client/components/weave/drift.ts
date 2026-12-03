/**
 * How a thread drifts sideways to meet the others at a shared event, as keyframes down the
 * canvas: between two keyframes with the same x it runs straight, and between two with different
 * x it eases across (a smoothstep), so a thread never jumps. `x` is in lane units, `y` in pixels.
 */
export interface Key {
  readonly y: number;
  readonly x: number;
}

/** Where a thread is held to `x`, from `start` to `end` (pixels). */
export interface Pull {
  readonly start: number;
  readonly end: number;
  readonly x: number;
}

/** Pixels over which a thread eases toward or away from a shared event. */
export const RAMP = 36;
const RAMP_STEP = 4;
const MIN_EASE = 14;

/**
 * The keyframes of one thread: straight at `home`, eased to each pull and held through it, and
 * home again after the last. A pull that starts before the previous one ends starts where it
 * ends, and two pulls too close for a return home ease straight from one to the next.
 */
export function driftKeys(home: number, pulls: readonly Pull[], height: number): Key[] {
  const keys: Key[] = [{ y: 0, x: home }];
  let y = 0;
  let x = home;
  for (const pull of [...pulls].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (pull.end <= y) {
      continue;
    }
    // Moving to another x takes at least a short ease, so a thread never jumps, even between events that overlap.
    const holdStart = Math.max(pull.start, y + (pull.x === x ? 1 : MIN_EASE));
    if (x !== home && holdStart - y > 2 * RAMP) {
      keys.push({ y: y + RAMP, x: home });
      y += RAMP;
      x = home;
    }
    keys.push({ y: Math.max(y, holdStart - RAMP), x });
    keys.push({ y: holdStart, x: pull.x });
    y = Math.max(pull.end, holdStart);
    keys.push({ y, x: pull.x });
    x = pull.x;
  }
  if (x !== home) {
    keys.push({ y: y + RAMP, x: home });
  }
  return keys.concat({ y: Math.max(height, y + RAMP), x: home });
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** The x of the thread at pixel `y`. */
export function xAt(keys: readonly Key[], y: number): number {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (first === undefined || last === undefined) {
    return 0;
  }
  if (y <= first.y) {
    return first.x;
  }
  for (let index = 1; index < keys.length; index += 1) {
    const from = keys[index - 1];
    const to = keys[index];
    if (from !== undefined && to !== undefined && y <= to.y) {
      return from.x === to.x
        ? from.x
        : from.x + (to.x - from.x) * smoothstep((y - from.y) / (to.y - from.y));
    }
  }
  return last.x;
}

/** The thread as an SVG polyline path, sampled on the eased stretches only. */
export function pathOf(keys: readonly Key[]): string {
  const [first, ...rest] = keys;
  if (first === undefined) {
    return '';
  }
  const parts = [`M${round(first.x)} ${round(first.y)}`];
  let from = first;
  for (const to of rest) {
    if (from.x !== to.x) {
      for (let y = from.y + RAMP_STEP; y < to.y; y += RAMP_STEP) {
        parts.push(`L${round(xAt(keys, y))} ${round(y)}`);
      }
    }
    parts.push(`L${round(to.x)} ${round(to.y)}`);
    from = to;
  }
  return parts.join(' ');
}

const round = (value: number): string => String(Math.round(value * 100) / 100);
