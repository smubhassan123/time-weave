import type { z } from 'zod';

import type { displayCalendarSchema } from '@/shared/model';
import { defaultDisplaySettings } from '@/shared/model';

type DisplayCalendar = z.infer<typeof displayCalendarSchema>;

/** The calendars shown by default, in order: AH, then CE (plan 11.4). */
export const defaultDisplayCalendars: readonly DisplayCalendar[] = ['hijri', 'ce'];

/** Ages default to lunar years, the way most sources count (plan 11.4). */
export const displayDefaults = {
  calendars: defaultDisplayCalendars,
  ages: defaultDisplaySettings.ages,
} as const;
