import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDateYears } from '@/shared/calendar';
import type { SubEvent } from '@/shared/model';

import type { PublicDeps } from './deps';
import { compareInTime, timeKeyOf } from './extent';
import { extentOfTiming, participantEntityOf, summariesOf } from './views';

/** How many of an event's participants a line about it names. */
export const SUB_EVENT_NAMES = 3;

/**
 * The events the author put inside `eventId` with a containment rule (plan 2.9, 3.4: Badr's
 * opening single combats), in time order. Only the rules the author wrote count, never what the
 * engine happens to entail. `perspective` is the entity read as, if any.
 */
export async function getSubEvents(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  perspective: string | undefined,
): Promise<SubEvent[]> {
  const { content, timing } = deps.repos;
  const ids = await content.subEventIds(release, eventId);
  if (ids.length === 0) {
    return [];
  }
  const resolved = (await timing.resolved(release, ids)).sort((a, b) =>
    compareInTime(timeKeyOf(a), timeKeyOf(b)),
  );
  const [summaries, own] = await Promise.all([
    summariesOf(deps, release, resolved),
    perspective === undefined ? [] : content.participations(release, [perspective]),
  ]);
  return Promise.all(
    summaries.map(async (summary) => {
      const cast = await content.participants(release, summary.id, {
        limit: SUB_EVENT_NAMES,
      });
      const people = await content.entities(
        release,
        cast.items.map((row) => row.entity_id),
      );
      return {
        id: summary.id,
        title: summary.title,
        years: labelDateYears(extentOfTiming(summary.timing)),
        people: cast.items.flatMap((row) => {
          const person = people.find((candidate) => candidate.id === row.entity_id);
          return person === undefined ? [] : [participantEntityOf(person)];
        }),
        participants: cast.total,
        takenPartIn: own.some((row) => row.event_id === summary.id),
      };
    }),
  );
}
