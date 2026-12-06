import type { DateWords } from '@/shared/calendar';

import type {
  HadithResponse,
  PassageEntry,
  PassageEra,
  PassageEvent,
  PassageResponse,
  SurahResponse,
} from './public-passages';

/**
 * What the Quran and hadith pages of a reader show (M55): the public read API's passages, with
 * each event reduced to what a page draws (its title) and its dates already worded in both
 * calendars. An event with no calendar bound has `dates: null`, and the page says it is undated.
 */

interface EventLink {
  readonly id: string;
  readonly title: string;
}

/** An event a passage is tied to: how, why, and when (`null` when the event has no date). */
export type PassageEventView = Omit<PassageEvent, 'event'> & {
  readonly event: EventLink;
  readonly dates: DateWords | null;
};

export type PassageView = Omit<PassageEntry, 'events' | 'era'> & {
  /** In time order, the undated ones last. */
  readonly events: readonly PassageEventView[];
  readonly era: (Omit<PassageEra, 'event'> & { readonly event: EventLink | null }) | null;
};

export interface SurahView {
  readonly release: number;
  readonly surah: SurahResponse['surah'];
  readonly passages: readonly PassageView[];
}

export interface HadithView {
  readonly release: number;
  readonly collection: HadithResponse['collection'];
  readonly passages: readonly PassageView[];
}

export interface PassagePageView {
  readonly release: number;
  /** The hadith collection of a hadith, to link back to it; `null` for a Quran verse. */
  readonly collection: HadithResponse['collection'] | null;
  readonly passage: PassageView &
    Pick<PassageResponse['passage'], 'source' | 'noteHtml' | 'noteSources'>;
}
