import type { DateWords } from '@/shared/calendar';

import type { PassageKind } from './passage-reference';
import type { PassageEraKey } from './passages';
import type { DateNote, EventSummary } from './public-api';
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

/**
 * A passage as the weave's bands place it (M56): where it is from, the events it was revealed
 * (Quran) or said (hadith) during, or else the era it is placed in. Its time is its events':
 * nothing here is a date.
 */
export interface WeavePassage {
  readonly id: string;
  readonly kind: PassageKind;
  /** "33:9-10", "Bukhari 3041". */
  readonly referenceText: string;
  /** The events it was revealed or said during (an `about` link places nothing), each once. */
  readonly eventIds: readonly string[];
  /** The era it is placed in, with the period event that defines the era in this release. */
  readonly era: {
    readonly key: PassageEraKey;
    readonly name: string;
    readonly eventId: string;
  } | null;
}

/**
 * What the weave knows of passages (M56), for the whole release and not only the selected lives:
 * every passage that is placed, and the events they are placed at with their timing and date
 * notes, so a passage is drawn as the event it is tied to is.
 */
export interface WeavePassages {
  /** Every event with a passage tied to it by any relation, which carries the passage marker. */
  readonly taggedEventIds: readonly string[];
  /** In reference order, the Quran before hadith. */
  readonly passages: readonly WeavePassage[];
  /** The events the passages are placed at and the period events of their eras. */
  readonly events: readonly EventSummary[];
  readonly dateNotes: Readonly<Record<string, DateNote>>;
}
