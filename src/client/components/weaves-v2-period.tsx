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
 * The title of a range of years in both calendars (M93): "1 AH – 10 AH", "Up to 610 CE" or "From
 * 11 AH", from the year each side is in. A calendar with a missing word on either side (a year
 * before 1 AH has no Hijri words) has none, so the CE words stand alone and nothing is said twice.
 */
export function rangeWords(since: DateWords | null, until: DateWords | null): DateWords {
  const text = strings.weavesV2.canvas;
  const words = (calendar: 'ah' | 'ce'): string | null => {
    const from = since?.[calendar] ?? null;
    const to = until?.[calendar] ?? null;
    if (since !== null && until !== null) {
      return from === null || to === null ? null : fillTemplate(text.rangeBetween, { from, to });
    }
    if (since !== null) {
      return from === null ? null : fillTemplate(text.rangeFrom, { from });
    }
    return to === null ? null : fillTemplate(text.rangeUpTo, { to });
  };
  return { ah: words('ah'), ce: words('ce') ?? '' };
}
