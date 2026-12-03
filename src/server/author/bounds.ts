import 'server-only';

import { ageWordsOf } from '@/server/public/reading';
import { extentOfTiming } from '@/server/public/views';
import { compileInput, planRelease } from '@/server/release';
import type { ReleaseRepos } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { labelDates } from '@/shared/calendar';
import { boundsResponseSchema } from '@/shared/model';
import type { BoundsQuery, BoundsResponse, NumrangeBounds } from '@/shared/model';
import { createQueries, pointId, toNumrangeBounds } from '@/shared/timing';

/** The window of an end that does not exist (an ongoing lifespan): nothing bounds it. */
const NO_END: NumrangeBounds = {
  lower: null,
  lowerInclusive: false,
  upper: null,
  upperInclusive: false,
};

/**
 * `GET /author/bounds` (FU-41, FU-82): what the rules solve one event to, and optionally one
 * entity's age at it, in the words of the reading page (`labelDates`, `ageWordsOf`). It runs the
 * same plan a publish would, so it answers only for an event of the next release and only while
 * that plan is `ready`: a draft, a problem, or a contradiction is said as such, and nothing is
 * guessed in its place (plan 1.5).
 */
export async function boundsFrom(repos: ReleaseRepos, query: BoundsQuery): Promise<BoundsResponse> {
  const plan = await planRelease(repos);
  if (plan.status === 'blocked') {
    return { status: 'unavailable', reason: plan.outcome.reason };
  }
  const { manifest, compiled, solved } = plan;
  if (!manifest.events.some(({ row }) => row.id === query.eventId)) {
    return { status: 'draft' };
  }
  const start = pointId(query.eventId, 'start');
  const windows = solved.groups.flatMap((group) =>
    group.status === 'consistent' && group.windows.has(start) ? [group.windows] : [],
  )[0];
  const startWindow = windows?.get(start);
  if (windows === undefined || startWindow === undefined) {
    throw new RangeError(`${query.eventId} is in no solved group`);
  }
  const endWindow = windows.get(pointId(query.eventId, 'end'));
  const dates = labelDates(
    extentOfTiming({
      start: toNumrangeBounds(startWindow),
      end: endWindow === undefined ? NO_END : toNumrangeBounds(endWindow),
    }),
  );

  const entityId = query.entityId;
  const takesPart =
    entityId !== undefined && manifest.entities.some(({ row }) => row.id === entityId);
  const age = takesPart
    ? createQueries(compileInput(manifest), compiled, solved).crossSection(
        { kind: 'event', eventId: query.eventId },
        [entityId],
      )[0]?.age
    : undefined;
  return boundsResponseSchema.parse({
    status: 'available',
    dates,
    age: ageWordsOf(age === undefined || age === null ? null : toNumrangeBounds(age)),
  });
}

export function readAuthorBounds(db: SessionClient, query: BoundsQuery): Promise<BoundsResponse> {
  return boundsFrom(createRepositories(db), query);
}
