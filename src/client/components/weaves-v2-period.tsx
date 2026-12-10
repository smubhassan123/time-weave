import type { DateWords } from '@/shared/calendar';
import { plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';

/** A period as weave v2's landing shows it: its name, years (when both ends are dated) and how many events fall in it. */
export interface PeriodOption {
  readonly id: string;
  readonly name: string;
  readonly years: DateWords | null;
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
