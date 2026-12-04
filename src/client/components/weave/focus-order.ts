import type { PlacedMark } from './layout';

/**
 * The marks in the order a keyboard reader meets them: down the page in time, and across the
 * lives (left to right) for an event two or more of them share. The page lists its marks in this
 * order, so Tab and Shift+Tab walk the weave the way it reads.
 */
export function focusOrder(marks: readonly PlacedMark[]): PlacedMark[] {
  return [...marks].sort(
    (a, b) =>
      a.y0 - b.y0 ||
      a.y1 - b.y1 ||
      a.laneIndex - b.laneIndex ||
      (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0),
  );
}

/** The marks of an ordered weave with one for each event: the first of it in lane order. */
export const eventMarks = (order: readonly PlacedMark[]): PlacedMark[] =>
  order.filter(
    (mark, index) => order.findIndex((other) => other.eventId === mark.eventId) === index,
  );

/**
 * The mark of the event before or after an event in the focus order (the ‹ and › of the docked
 * card): one mark for each event, the first in lane order. `null` at either end, or for an event
 * that is not drawn.
 */
export function neighbourMark(
  order: readonly PlacedMark[],
  eventId: string,
  step: 1 | -1,
): PlacedMark | null {
  const events = eventMarks(order);
  const at = events.findIndex((mark) => mark.eventId === eventId);
  return at < 0 ? null : (events[at + step] ?? null);
}
