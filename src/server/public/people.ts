import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDates } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import type { Composition, ParticipantEntity, ParticipantsPage } from '@/shared/model';

import type { PublicDeps } from './deps';
import { compositionOf, getParticipants } from './events';
import { extentOfTiming, participantEntityOf, summariesOf } from './views';

/** Everyone in one event (W2b, M2b): the event, how its cast is made up, and the first page of it. */
export interface EventPeople {
  readonly release: number;
  readonly event: { readonly id: string; readonly title: string };
  readonly dates: DateWords | null;
  /** The life in view, when it takes part in the event: it is already in the weave. */
  readonly life: ParticipantEntity | null;
  readonly composition: Composition;
  readonly participants: ParticipantsPage;
}

/** `lifeId` is the life the reader came from; a life that takes no part in the event is not in view. */
export async function getEventPeople(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  lifeId: string | undefined,
): Promise<EventPeople> {
  const { content, timing } = deps.repos;
  const resolved = await timing.resolved(release, [eventId]);
  const [summary] = await summariesOf(deps, release, resolved);
  if (summary === undefined) {
    throw new AppError('not_found', 'That event is not in this release.');
  }
  const [page, composition, lifeParts, lifeRecords] = await Promise.all([
    getParticipants(deps, release, eventId, {}),
    compositionOf(deps, release, eventId, undefined),
    lifeId === undefined ? [] : content.participations(release, [lifeId], eventId),
    lifeId === undefined ? [] : content.entities(release, [lifeId]),
  ]);
  const [life] = lifeRecords;
  return {
    release: release.number,
    event: { id: eventId, title: summary.title },
    dates: labelDates(extentOfTiming(summary.timing)),
    life: lifeParts.length === 0 || life === undefined ? null : participantEntityOf(life),
    composition,
    participants: page.participants,
  };
}
