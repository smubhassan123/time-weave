import type { DateWords } from '@/shared/calendar';

import type { OrderAnswer } from './engine-answers';
import type {
  Composition,
  EventResponse,
  ParticipantEntity,
  ParticipantsPage,
  ParticipationDetail,
  Source,
} from './public-api';

/**
 * What the pages of an event read as someone show (W8, M10; plan 2.9): the public read services
 * put it together on the server and the page components draw it, so the shapes live here once.
 * Words are already worded and dates already in both calendars, so the browser only chooses
 * between them.
 */

/** The age in whole years at an event, in each year type, as words: "Age 52 to 54". */
export interface AgeWords {
  readonly lunar: string;
  readonly solar: string;
}

/**
 * One numbered line of "How we know": what is claimed, and the basis for it. The date and the
 * age come in both calendars or year types, which the reader's display settings choose between.
 */
export type HowWeKnowClaim =
  | { readonly kind: 'date'; readonly dates: DateWords | null; readonly basis: string }
  | { readonly kind: 'text'; readonly text: string; readonly basis: string }
  | { readonly kind: 'age'; readonly age: AgeWords; readonly basis: string };

/** How the order of two events reads: a short statement, and why it can be said (or not). */
export interface OrderWords {
  readonly head: string;
  readonly detail: string;
}

/** How the event being read stands to one of its neighbours in a life: "Before or after?". */
export interface OrderComparison {
  readonly id: string;
  readonly title: string;
  /** What the engine entails about the starts of the event and the neighbour. */
  readonly answer: OrderAnswer;
  readonly words: OrderWords;
}

/** An event placed inside another by a rule of the author: its own time, and who took part. */
export interface SubEvent {
  readonly id: string;
  readonly title: string;
  /** The years in both calendars; `null` for an event with no calendar bound. */
  readonly years: DateWords | null;
  /** The first few who took part, in the author's order, and how many did in all. */
  readonly people: readonly ParticipantEntity[];
  readonly participants: number;
  /** Whether the entity the page is read as takes part in it. */
  readonly takenPartIn: boolean;
}

export interface ReadingEvent {
  readonly release: number;
  readonly event: EventResponse['event'];
  /** The entity whose part leads; `null` when the event is read as everyone. */
  readonly perspective: ParticipantEntity | null;
  /** The perspective's own parts in the event, led by the narrative. Empty for everyone. */
  readonly parts: readonly ParticipationDetail[];
  /** The event's dates in both calendars; `null` for an event with no calendar bound. */
  readonly dates: DateWords | null;
  /** The author's own wordings of the dates, shown beside them; empty for none. */
  readonly dateWordings: readonly string[];
  /** The sources the date's rules cite, shown under the date; empty for none. */
  readonly dateSources: readonly Source[];
  /** The perspective's age at the event; `null` for everyone or when the release has no bound. */
  readonly age: AgeWords | null;
  readonly claims: readonly HowWeKnowClaim[];
  /** Who the event can be read as besides everyone: the life in view, who leads, a few of the cast. */
  readonly readAs: readonly ParticipantEntity[];
  /**
   * Who reader v2's "Read as" offers (M79): the life in view when it takes part, then everyone
   * else whose part has a headline or an account, in the author's order. Not capped, unlike `readAs`.
   */
  readonly readAsText: readonly ParticipantEntity[];
  readonly within: readonly SubEvent[];
  readonly comparisons: readonly OrderComparison[];
  /** The first page of the others, and how everyone in the event is made up. */
  readonly participants: ParticipantsPage;
  readonly composition: Composition;
}
