import { normalizeSearchText } from '@/shared/helpers';
import type { EventListItem } from '@/shared/model';

import { bestSimilarity, mostAlike } from './duplicates';

/**
 * Possible duplicates of a new event by similar titles (plan 7.1). Two events with the same
 * people are more likely to be one event, so a shared participant raises the score. The author is
 * only told: a shared event stays one event, and nothing is ever merged automatically.
 */

/** Added to the score of an event that shares a participant. It never makes up for no likeness. */
const SHARED_PARTICIPANT_BOOST = 0.25;

export interface SimilarEvent {
  readonly id: string;
  readonly title: string;
  readonly readiness: EventListItem['readiness'];
  /** Whether it has a participant the new event has too. */
  readonly sharesParticipants: boolean;
}

export interface EventTitles {
  readonly title: string;
  readonly titleAr: string;
  readonly participantIds: readonly string[];
}

/** The normalized forms of a title, in every language it was written in. */
function titleForms({ title, titleAr }: { title: string; titleAr: string | null }): string[] {
  return [
    ...new Set([title, titleAr ?? ''].map(normalizeSearchText).filter((form) => form !== '')),
  ];
}

/**
 * The other events, lifespans left out, whose titles look like this one's, most alike first.
 * `candidates` may include the event itself, which is never its own duplicate.
 */
export function findSimilarEvents(
  event: EventTitles & { readonly id?: string },
  candidates: readonly EventListItem[],
): SimilarEvent[] {
  const forms = titleForms(event);
  const people = new Set(event.participantIds);
  return mostAlike(
    candidates
      .filter((other) => other.id !== event.id && other.lifespanOf === null)
      .map((other) => {
        const likeness = bestSimilarity(forms, titleForms(other));
        const sharesParticipants = other.participantIds.some((id) => people.has(id));
        return {
          item: {
            id: other.id,
            title: other.title,
            readiness: other.readiness,
            sharesParticipants,
          },
          score:
            likeness > 0 && sharesParticipants ? likeness + SHARED_PARTICIPANT_BOOST : likeness,
          name: other.title,
        };
      }),
  );
}
