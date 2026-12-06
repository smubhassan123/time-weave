import { exactInstant, labelDateYears, startOfDay } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { crossSectionAtText } from '@/shared/model';
import type { CrossSectionAt } from '@/shared/model';

import type { PlacedMark } from './layout';
import type { TimeScale } from './scale';

/** A date or a span the reader put the line on (a jump, or a link): not an event. */
export type Moment = Exclude<CrossSectionAt, { readonly kind: 'event' }>;

/** A scroll position is rounded to the screen's pixels, so a line is "still there" within these. */
const SLACK = 2;
/**
 * A thousandth of a pixel, the finest the scale places a time at (it rounds down to it). A pixel
 * is never more than a few hours at the closest zoom, so this stays inside the day.
 */
const MILLI_PIXEL = 0.001;

/** The axis value at a pixel, rounded up out of the thousandth the scale rounds it down to. */
const timeAt = (scale: TimeScale, y: number) => scale.atPx(y + MILLI_PIXEL);

/**
 * What the cross-section is asked at the reading line (plan 9.3), `y` pixels from the top of the
 * canvas. The reader may have put the line on an event, a date, or a span (by jumping, stepping,
 * opening an event, or a link); while the line is still there, that is the cursor, the most
 * precise one (an event over a moment). Anywhere else it is the start of the day the line is on.
 * The day is the finest the calendar words, so a line that moves within a day asks the same
 * question.
 */
export function readingAt(view: {
  readonly y: number;
  readonly scale: TimeScale;
  /** The marks of the weave (any order). */
  readonly marks: readonly PlacedMark[];
  readonly eventId: string | null;
  readonly moment: Moment | null;
}): CrossSectionAt {
  const { y, scale, moment } = view;
  if (
    view.eventId !== null &&
    view.marks.some((mark) => mark.eventId === view.eventId && y >= mark.y0 && y <= mark.y1)
  ) {
    return { kind: 'event', eventId: view.eventId };
  }
  if (moment?.kind === 'instant' && Math.abs(y - scale.toPx(moment.at)) <= SLACK) {
    return moment;
  }
  if (
    moment?.kind === 'span' &&
    y >= scale.toPx(moment.from) - SLACK &&
    y <= scale.toPx(moment.to) + SLACK
  ) {
    return moment;
  }
  return { kind: 'instant', at: startOfDay(timeAt(scale, y)) };
}

/** The year the line is on, for the small label on it: "5 AH", "626 CE". */
export function lineYear(scale: TimeScale, y: number): DateWords | null {
  return labelDateYears(exactInstant(startOfDay(timeAt(scale, y))));
}

/**
 * Where the weave says the reading line is, in the address and in the links that leave the weave:
 * the event the line settled on, else the date or span it settled at (`date` is the text after
 * `cursor=date:`). Before the line has settled (nothing measured yet) it is the event the weave
 * opened at, so a link made at once still says where the view began. An event the line was put on
 * and has left is no longer the cursor.
 */
export function addressCursor(
  settled: CrossSectionAt | null,
  opened: string | null,
): { readonly eventId?: string; readonly date?: string } {
  if (settled === null) {
    return opened === null ? {} : { eventId: opened };
  }
  return settled.kind === 'event'
    ? { eventId: settled.eventId }
    : { date: crossSectionAtText(settled).slice('date:'.length) };
}
