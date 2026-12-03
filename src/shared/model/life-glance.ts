import { isOneDay, labelDateYears, labelDates } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';

import type { NumrangeBounds } from './bounds';

/**
 * A life at a glance (W7, M9, plan 2.2): where it began, the chapters and offices of it in time
 * order, and where it ended. The rows carry the dates as words in both calendars and no
 * label, so the page words them from `strings`. Nothing here is invented: a date the release
 * does not have is `null`, an end that is not known says so, and an end that has not come is
 * `continues`, which is a different thing.
 */

/** A phase or a tenure of the life, with the window it may fall in. */
export interface GlanceChapter {
  readonly id: string;
  readonly title: string;
  /** A tenure is an office held; a phase is a stretch of the life. */
  readonly office: boolean;
  readonly extent: NumrangeBounds;
}

export type GlanceRow =
  | {
      /** The start and the end of the lifespan; the page words them for the kind of entity. */
      readonly kind: 'born' | 'died';
      /** The date in both calendars, or `null` when the release has no date for it. */
      readonly when: DateWords | null;
      /** The date is a range, not a day, so the row is drawn dashed. */
      readonly range: boolean;
    }
  | { readonly kind: 'continues' }
  | {
      readonly kind: 'chapter' | 'office';
      readonly id: string;
      readonly title: string;
      readonly when: DateWords | null;
    };

function bornOrDied(kind: 'born' | 'died', window: NumrangeBounds): GlanceRow {
  const when = labelDates(window);
  return { kind, when, range: when !== null && !isOneDay(window) };
}

/**
 * The rows of a life: born, its chapters as given (time order is the caller's), then died, or
 * `continues` for a life that goes on. `born` and `died` are the windows the release has for
 * the start and the end of the lifespan; an unbounded one gives a row with no date.
 */
export function lifeAtAGlance(life: {
  readonly born: NumrangeBounds;
  readonly died: NumrangeBounds;
  readonly isOngoing: boolean;
  readonly chapters: readonly GlanceChapter[];
}): GlanceRow[] {
  return [
    bornOrDied('born', life.born),
    ...life.chapters.map((chapter): GlanceRow => ({
      kind: chapter.office ? 'office' : 'chapter',
      id: chapter.id,
      title: chapter.title,
      // The years are what a row has room for; a window with an open side is worded in full.
      when: labelDateYears(chapter.extent) ?? labelDates(chapter.extent),
    })),
    life.isOngoing ? { kind: 'continues' } : bornOrDied('died', life.died),
  ];
}
