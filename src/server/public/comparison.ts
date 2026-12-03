import 'server-only';

import { z } from 'zod';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { defaultDisplayCalendars } from '@/shared/conventions';
import { decimalStringSchema, entityTypeSchema, idSchema } from '@/shared/model';
import type { ComparisonResponse, OrderAnswer } from '@/shared/model';
import { pointId } from '@/shared/timing';

import { decodeCursor, encodeCursor } from './cursor';
import { dateNotesOf } from './date-notes';
import type { PublicDeps } from './deps';
import { compareInTime, extentsOverlap, timeKeyOf } from './extent';
import { loadQueries } from './stored-graph';
import { summariesOf, summariesOfParticipations } from './views';

/** Events per page of a comparison (plan 9.7): a long selection pages, and nothing is dropped. */
export const COMPARISON_PAGE_SIZE = 100;

export interface ComparisonRequest {
  /** The selected lives, in lane order, without repeats. */
  readonly entities: readonly string[];
  /** The viewport `[from, to)` in axis seconds; a missing side is open. */
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly mode: 'lanes' | 'merged';
  readonly cursor: string | undefined;
}

const positionSchema = z.strictObject({
  bound: decimalStringSchema.nullable(),
  eventId: idSchema,
});

/** The entities, the mode, and the window: what a cursor of this comparison is bound to. */
const scopeOf = (request: ComparisonRequest): string =>
  [
    'comparison',
    request.entities.join(','),
    request.mode,
    request.from ?? '',
    request.to ?? '',
  ].join(':');

/**
 * The events of the comparison, in the order of a page: every event in which a selected life
 * takes part, with the lives' own lifespans, whose possible extent overlaps the viewport and
 * that have some calendar bound (plan 6.8). Nothing outside the selection changes a bound:
 * these are the release's own resolved windows (invariants 1 and 9).
 */
async function candidatesOf(
  deps: PublicDeps,
  release: PublishedRelease,
  request: ComparisonRequest,
  eventIds: readonly string[],
): Promise<PublicResolvedEvent[]> {
  const resolved = await deps.repos.timing.resolved(release, eventIds, {
    from: request.from ?? null,
    to: request.to ?? null,
  });
  return resolved.sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
}

/**
 * What is known about the order of the starts of each pair of events of a page that are in the
 * same component and whose possible extents overlap (plan 9.5). The key is
 * `"{a}.start,{b}.start"` and the value is `before`, `after`, or `same_time`. A pair that has no
 * key is unknown, or not in one component, or cannot overlap, and the reader treats it as unknown.
 */
async function orderSummaryOf(
  deps: PublicDeps,
  release: PublishedRelease,
  events: readonly PublicResolvedEvent[],
): Promise<Record<string, OrderAnswer>> {
  const pairs = events.flatMap((a, index) =>
    events
      .slice(index + 1)
      .filter(
        (b) =>
          a.componentResultId === b.componentResultId &&
          extentsOverlap(a.possibleExtent, b.possibleExtent),
      )
      .map((b) => [a, b] as const),
  );
  if (pairs.length === 0) {
    return {};
  }
  const { queries } = await loadQueries(deps, release, [
    ...new Set(pairs.map(([a]) => a.componentResultId)),
  ]);
  const summary: Record<string, OrderAnswer> = {};
  for (const [a, b] of pairs) {
    const answer = queries.order(pointId(a.eventId, 'start'), pointId(b.eventId, 'start'));
    if (answer !== 'unknown') {
      summary[`${a.eventId}.start,${b.eventId}.start`] = answer;
    }
  }
  return summary;
}

/**
 * `GET /r/{release}/comparison?entities=&from=&to=&mode=&cursor=` (plan 9.2, 9.5, 6.8). Lanes
 * for the selected lives, a page of their events with timing, their participations in those
 * events (role and headline, never a narrative), the period bands, what the date rules say
 * beside the bounds (precision, approximate wording, pending dates), and the known order between
 * overlapping events. Adding or removing a life changes which events are listed, never an
 * event's timing, which comes from the release.
 */
export async function getComparison(
  deps: PublicDeps,
  release: PublishedRelease,
  request: ComparisonRequest,
  pageSize = COMPARISON_PAGE_SIZE,
): Promise<ComparisonResponse> {
  const { content, timing } = deps.repos;
  const scope = scopeOf(request);
  const after =
    request.cursor === undefined
      ? undefined
      : decodeCursor(
          deps.cursorKey,
          request.cursor,
          { release: release.number, scope },
          positionSchema,
        );

  const identities = await content.entityIdentities(release, request.entities);
  const lanes = request.entities.map((id) => {
    const identity = identities.find((candidate) => candidate.id === id);
    if (identity === undefined) {
      throw new AppError('not_found', `The life ${id} is not in this release.`);
    }
    return {
      entityId: id,
      type: entityTypeSchema.parse(identity.entity_type),
      lifespanEventId: identity.lifespan_event_id,
    };
  });
  const participations = await content.participations(release, request.entities);
  const candidates = await candidatesOf(deps, release, request, [
    ...new Set([
      ...lanes.map((lane) => lane.lifespanEventId),
      ...participations.map((row) => row.event_id),
    ]),
  ]);

  const rest =
    after === undefined
      ? candidates
      : candidates.filter((event) => compareInTime(timeKeyOf(event), after) > 0);
  const page = rest.slice(0, pageSize);
  const last = page[page.length - 1];
  const nextCursor =
    rest.length > pageSize && last !== undefined
      ? encodeCursor(deps.cursorKey, {
          release: release.number,
          scope,
          position: timeKeyOf(last),
        })
      : null;

  const periodIds = await content.eventIdsOfClass(release, 'period');
  const periods = (
    await timing.resolved(release, periodIds, {
      from: request.from ?? null,
      to: request.to ?? null,
    })
  ).sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  const onPage = new Set(page.map((event) => event.eventId));
  const shown = [...page, ...periods.filter((period) => !onPage.has(period.eventId))];

  const [events, marks, orderSummary, dateRules] = await Promise.all([
    summariesOf(deps, release, shown),
    summariesOfParticipations(
      deps,
      participations.filter((row) => onPage.has(row.event_id)),
    ),
    orderSummaryOf(deps, release, page),
    content.dateRules(
      release,
      shown.map((event) => event.eventId),
    ),
  ]);

  return {
    release: release.number,
    axis: {
      unit: 'second',
      policyVersion: release.normalizerVersion,
      displayCalendars: [...defaultDisplayCalendars],
    },
    lanes,
    events,
    participations: marks,
    periods: periods.map((period) => ({ id: period.eventId, eventId: period.eventId })),
    dateNotes: dateNotesOf(dateRules),
    orderSummary,
    nextCursor,
  };
}
