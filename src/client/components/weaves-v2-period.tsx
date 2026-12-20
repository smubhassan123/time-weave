import type { DateWords } from '@/shared/calendar';
import { fillTemplate, plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';

/** A period as weave v2's landing shows it: its name, years (when both ends are dated) and how many events fall in it. */
export interface PeriodOption {
  readonly id: string;
  readonly name: string;
  readonly years: DateWords | null;
  /** The id of the period it lies inside, or `null` for a top-level period (M97). */
  readonly parent: string | null;
  readonly events: number;
}

/** "570–610 CE · 3 events": the years in the reader's calendars, when the period has them, then its events. */
export function PeriodWords({
  period,
}: {
  readonly period: Pick<PeriodOption, 'years' | 'events'>;
}) {
  return (
    <>
      {period.years === null ? null : (
        <>
          <DateLabel ah={period.years.ah} ce={period.years.ce} /> ·{' '}
        </>
      )}
      {plural(period.events, strings.weavesV2.periodEvents)}
    </>
  );
}

/**
 * A range of years in words (M93): "1 AH – 10 AH", "Up to 610 CE" or "From 11 AH", from the words
 * of each side; a side that is `null` is open. Both open say nothing (`null`).
 */
export function rangeText(from: string | null, to: string | null): string | null {
  const text = strings.weavesV2.canvas;
  if (from !== null && to !== null) {
    return fillTemplate(text.rangeBetween, { from, to });
  }
  if (from !== null) {
    return fillTemplate(text.rangeFrom, { from });
  }
  return to === null ? null : fillTemplate(text.rangeUpTo, { to });
}

/**
 * The title of a range of years in both calendars (M93): "1 AH – 10 AH", "Up to 610 CE" or "From
 * 11 AH", from the year each side is in. A calendar with a missing word on either side (a year
 * before 1 AH has no Hijri words) has none, so the CE words stand alone and nothing is said twice.
 */
export function rangeWords(since: DateWords | null, until: DateWords | null): DateWords {
  const words = (calendar: 'ah' | 'ce'): string | null => {
    const from = since?.[calendar] ?? null;
    const to = until?.[calendar] ?? null;
    return (since !== null && from === null) || (until !== null && to === null)
      ? null
      : rangeText(from, to);
  };
  return { ah: words('ah'), ce: words('ce') ?? '' };
}
