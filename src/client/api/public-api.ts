import {
  crossSectionResponseSchema,
  eventResponseSchema,
  participantsResponseSchema,
  releaseApiRoot,
} from '@/shared/model';
import type { CrossSectionResponse, ParticipantsQuery } from '@/shared/model';

import { apiFetch } from './api-fetch';

/** A query string of the parameters that are set, in the order given. */
function queryOf(params: Readonly<Record<string, string | undefined>>): string {
  const set = new URLSearchParams(
    Object.entries(params).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])),
  );
  return set.size === 0 ? '' : `?${set.toString()}`;
}

/**
 * The public read API's calls that the browser makes (plan 9.5), each with its path and
 * response schema stated once, as `authorApi` does for the author's. Components use these.
 */
export const publicApi = {
  /**
   * An event, read as the entity `perspective` when given (the neutral view when it is not in it).
   * `options.priority` is `low` for an event read ahead of need.
   */
  event: (
    release: number,
    eventId: string,
    perspective?: string,
    options?: { readonly priority: 'low' },
  ) =>
    apiFetch(`${releaseApiRoot(release)}/events/${eventId}${queryOf({ perspective })}`, {
      method: 'GET',
      schema: eventResponseSchema,
      ...options,
    }),
  /**
   * A page of the participants of an event: the first page of the list `role`, `q` and
   * `exclude` make, or the one `cursor` names (with the same parameters it was made for).
   */
  participants: (release: number, eventId: string, query: ParticipantsQuery) =>
    apiFetch(
      `${releaseApiRoot(release)}/events/${eventId}/participants${queryOf({
        cursor: query.cursor,
        role: query.role,
        q: query.q,
        exclude: query.exclude,
      })}`,
      { method: 'GET', schema: participantsResponseSchema },
    ),
  /**
   * Who was alive at a moment (plan 9.3): each of the lives' status, age, roles, offices, and era
   * at `at`, written as the route reads it (`event:{id}`, `date:{seconds}`, `date:{from}..{to}`).
   * Ages are counted in the year type given (the reader's choice).
   */
  crossSection: (
    release: number,
    entities: readonly string[],
    at: string,
    ages: CrossSectionResponse['ages'],
  ) =>
    apiFetch(
      `${releaseApiRoot(release)}/cross-section${queryOf({ entities: entities.join(','), at, ages })}`,
      { method: 'GET', schema: crossSectionResponseSchema },
    ),
} as const;
