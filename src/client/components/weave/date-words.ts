import { labelWindow, labelYears } from '@/shared/calendar';
import type { Precision } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import type { DateNote, EventSummary, NumrangeBounds } from '@/shared/model';
import { strings } from '@/shared/strings';

import { extentOf } from './marks';
import type { Mark } from './marks';

/** A date in both calendars, as `DateLabel` takes it. */
export interface Words {
  readonly ah: string;
  readonly ce: string;
}

const words = strings.weave.words;

/**
 * The years of a window in one calendar: "628 CE", "5–7 AH", or `null` where the calendar has
 * no short label (an open side, or a day before 1 AH). A missing date stays missing.
 */
const yearsOf = (window: NumrangeBounds, calendar: 'ce' | 'hijri') => labelYears(window, calendar);

/** The years of a duration in one calendar, or `null` when neither end has a short label. */
function spanIn(
  start: NumrangeBounds,
  end: NumrangeBounds,
  ongoing: boolean,
  calendar: 'ce' | 'hijri',
): string | null {
  const from = yearsOf(start, calendar);
  const until = ongoing ? null : yearsOf(end, calendar);
  if (from !== null && until !== null) {
    return fillTemplate(words.range, { start: from, end: until });
  }
  if (from !== null) {
    return fillTemplate(ongoing ? words.since : words.from, { when: from });
  }
  return until === null ? null : fillTemplate(words.until, { when: until });
}

/** A duration in both calendars; a calendar with no label for it shows the CE words instead. */
function span(start: NumrangeBounds, end: NumrangeBounds, ongoing: boolean): Words {
  const ce =
    spanIn(start, end, ongoing, 'ce') ??
    labelWindow({ ...start, upper: end.upper, upperInclusive: end.upperInclusive }, 'year');
  return { ce, ah: spanIn(start, end, ongoing, 'hijri') ?? ce };
}

/**
 * The words that say when an event was, in the reader's calendars (plan 10.3). Every label is at
 * least as wide as the window and never names a midpoint, because the calendar module words
 * them. A one-sided window reads "After …" or "Before …" and never names the edge of the canvas.
 * The Hijri words are at the level of years, which is what the calendar can name for a window.
 */
export function wordsOf(event: EventSummary, mark: Mark, note: DateNote, ongoing: boolean): Words {
  const { timing } = event;
  if (event.kind === 'duration') {
    return span(timing.start, timing.end, ongoing);
  }
  const window = extentOf(timing);
  const precision: Precision =
    mark.shape === 'known-period' && (note.precision === 'month' || note.precision === 'year')
      ? note.precision
      : 'day';
  const ce = labelWindow(window, precision);
  const years = yearsOf(window, 'hijri');
  if (years === null) {
    return { ce, ah: ce };
  }
  if (mark.shape === 'known-day' || mark.shape === 'known-period') {
    return { ce, ah: fillTemplate(words.inYears, { years }) };
  }
  return {
    ce,
    ah: mark.shape === 'between' ? fillTemplate(words.sometimeInYears, { years }) : ce,
  };
}
