import { eventMarks, neighbourMark } from './focus-order';
import type { PlacedMark } from './layout';

/** How an event meets the reading line: for certain, or only possibly (its date is not settled). */
export type Crossing = 'definitely' | 'possibly';

/**
 * Whether a mark crosses the line at `y` (pixels from the top of the canvas), by what is drawn:
 * a mark crosses where its band is. It crosses for certain on a known day, and inside the solid
 * core of a span; anywhere else in its band (a window of "sometime between", a known month, an
 * open side, the hatched ends of a span) the event is only possibly on the line, because the
 * date does not say it is.
 */
export function crossingOf(mark: PlacedMark, y: number): Crossing | null {
  if (y < mark.y0 || y > mark.y1) {
    return null;
  }
  const inCore = mark.core !== null && y >= mark.core.y0 && y <= mark.core.y1;
  return mark.mark.shape === 'known-day' || inCore ? 'definitely' : 'possibly';
}

/** An event on the line: its first mark in reading order, and how it crosses. */
export interface OnTheLine {
  readonly mark: PlacedMark;
  readonly crossing: Crossing;
}

/**
 * The events crossing the line, in reading order, each once. `order` is the weave's marks in
 * focus order (`focusOrder`), so an event shared by several lives is one entry.
 */
export function eventsOnLine(order: readonly PlacedMark[], y: number): OnTheLine[] {
  return eventMarks(order).flatMap((mark) => {
    const crossing = crossingOf(mark, y);
    return crossing === null ? [] : [{ mark, crossing }];
  });
}

/**
 * The events on the line as the panel lists them: those that cross it for certain, then those
 * that only possibly do, each with the narrowest window first (so a bead on its day comes before
 * an event dated to a decade), and events of one width in the order they came in.
 */
export function orderOnLine(items: readonly OnTheLine[]): {
  readonly certain: readonly OnTheLine[];
  readonly possible: readonly OnTheLine[];
} {
  const byWidth = (a: OnTheLine, b: OnTheLine) => a.mark.y1 - a.mark.y0 - (b.mark.y1 - b.mark.y0);
  return {
    certain: items.filter(({ crossing }) => crossing === 'definitely').sort(byWidth),
    possible: items.filter(({ crossing }) => crossing === 'possibly').sort(byWidth),
  };
}

/** The closest event wholly above the line and the closest wholly below it. */
export interface Nearest {
  readonly above: PlacedMark | null;
  readonly below: PlacedMark | null;
}

/** The nearest events either side of the line, by the edge of the band that is nearer to it. */
export function nearestEvents(order: readonly PlacedMark[], y: number): Nearest {
  const events = eventMarks(order);
  const above = events.filter((mark) => mark.y1 < y).sort((a, b) => b.y1 - a.y1)[0] ?? null;
  const below = events.filter((mark) => mark.y0 > y).sort((a, b) => a.y0 - b.y0)[0] ?? null;
  return { above, below };
}

/** Where the event the dock shows is to the line. */
export type Place = Crossing | 'above' | 'below';

/**
 * The one event a small card shows for the line: the first on it, else the nearer of the closest
 * above and below it (the one above when they are as near). `null` when nothing is drawn.
 */
export function eventAtLine(
  order: readonly PlacedMark[],
  y: number,
): { readonly mark: PlacedMark; readonly place: Place } | null {
  const [first] = eventsOnLine(order, y);
  if (first !== undefined) {
    return { mark: first.mark, place: first.crossing };
  }
  const { above, below } = nearestEvents(order, y);
  if (above !== null && (below === null || y - above.y1 <= below.y0 - y)) {
    return { mark: above, place: 'above' };
  }
  return below === null ? null : { mark: below, place: 'below' };
}

/**
 * The event "Earlier" (-1) or "Later" (1) steps to, one at a time, in the order of the page. From
 * an event the reader put the line on (`from`, while it is still on the line) it is the event
 * before or after that one. From the line itself it is the one before the first event on it or
 * after the last, and with nothing on it the nearest above or below. `null` at either end.
 */
export function stepTarget(
  order: readonly PlacedMark[],
  y: number,
  direction: 1 | -1,
  from: string | null,
): PlacedMark | null {
  const onLine = eventsOnLine(order, y);
  if (from !== null && onLine.some(({ mark }) => mark.eventId === from)) {
    return neighbourMark(order, from, direction);
  }
  const edge = direction === -1 ? onLine[0] : onLine.at(-1);
  if (edge !== undefined) {
    return neighbourMark(order, edge.mark.eventId, direction);
  }
  const { above, below } = nearestEvents(order, y);
  return direction === -1 ? above : below;
}
