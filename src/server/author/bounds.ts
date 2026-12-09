import 'server-only';

import { ageWordsOf } from '@/server/public/reading';
import { extentOfTiming } from '@/server/public/views';
import { compileInput, planRelease } from '@/server/release';
import type { ReleasePlan, ReleaseRepos } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { labelDates } from '@/shared/calendar';
import { boundsResponseSchema, pathTimingResponseSchema } from '@/shared/model';
import type {
  BoundsQuery,
  BoundsResponse,
  NumrangeBounds,
  PathTimingResponse,
} from '@/shared/model';
import { createQueries, pointId, toNumrangeBounds } from '@/shared/timing';
import type { EndpointWindow, SolveResult } from '@/shared/timing';

/** The window of an end that does not exist (an ongoing lifespan): nothing bounds it. */
const NO_END: NumrangeBounds = {
  lower: null,
  lowerInclusive: false,
  upper: null,
  upperInclusive: false,
};

/** What the rules solve each point of a `ready` plan to, by point id (`pointId`). */
export function solvedWindows(solved: SolveResult): ReadonlyMap<string, EndpointWindow> {
  return new Map(
    solved.groups.flatMap((group) => (group.status === 'consistent' ? [...group.windows] : [])),
  );
}

/**
 * The windows an event's start and end are solved to, or `null` when its start is in no solved
 * group. An end the rules do not bound (an ongoing lifespan) is the window nothing bounds.
 */
function eventWindows(
  windows: ReadonlyMap<string, EndpointWindow>,
  eventId: string,
): { readonly start: NumrangeBounds; readonly end: NumrangeBounds } | null {
  const start = windows.get(pointId(eventId, 'start'));
  const end = windows.get(pointId(eventId, 'end'));
  return start === undefined
    ? null
    : { start: toNumrangeBounds(start), end: end === undefined ? NO_END : toNumrangeBounds(end) };
}

/**
 * `GET /author/bounds` (FU-41, FU-82): what the rules solve one event to, and optionally one
 * entity's age at it, in the words of the reading page (`labelDates`, `ageWordsOf`). It runs the
 * same plan a publish would, so it answers only for an event of the next release and only while
 * that plan is `ready`: a draft, a problem, or a contradiction is said as such, and nothing is
 * guessed in its place (plan 1.5).
 */
export async function boundsFrom(repos: ReleaseRepos, query: BoundsQuery): Promise<BoundsResponse> {
  return boundsOfPlan(await planRelease(repos), query);
}

/**
 * What `boundsFrom` answers, from a plan already made. A save that answers with the check and
 * the open event's bounds makes one plan and reads both from it (M74).
 */
export function boundsOfPlan(plan: ReleasePlan, query: BoundsQuery): BoundsResponse {
  if (plan.status === 'blocked') {
    return { status: 'unavailable', reason: plan.outcome.reason };
  }
  const { manifest, compiled, solved } = plan;
  if (!manifest.events.some(({ row }) => row.id === query.eventId)) {
    return { status: 'draft' };
  }
  const own = eventWindows(solvedWindows(solved), query.eventId);
  if (own === null) {
    throw new RangeError(`${query.eventId} is in no solved group`);
  }
  const dates = labelDates(extentOfTiming(own));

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

/**
 * `GET /author/path-timing`: the windows the rules solve every event of the next release to, so
 * the path editor can date its steps and tell when one comes before the last in time without
 * asking again after each move. Same plan, same answer as `boundsFrom`; an event outside the
 * next release (a draft) is not listed.
 */
export async function pathTimingFrom(repos: ReleaseRepos): Promise<PathTimingResponse> {
  const plan = await planRelease(repos);
  if (plan.status === 'blocked') {
    return { status: 'unavailable', reason: plan.outcome.reason };
  }
  const windows = solvedWindows(plan.solved);
  return pathTimingResponseSchema.parse({
    status: 'available',
    events: plan.manifest.events.flatMap(({ row }) => {
      const own = eventWindows(windows, row.id);
      return own === null ? [] : [{ eventId: row.id, ...own }];
    }),
  });
}

export function readAuthorPathTiming(db: SessionClient): Promise<PathTimingResponse> {
  return pathTimingFrom(createRepositories(db));
}
