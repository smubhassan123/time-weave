import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import type { DateWords } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import type {
  ComparisonResponse,
  EventSummary,
  ParticipationSummary,
  WeavePassages,
} from '@/shared/model';

import { COMPARISON_PAGE_SIZE, getComparison } from './comparison';
import type { ComparisonRequest } from './comparison';
import type { PublicDeps } from './deps';
import { getUnplaced } from './unplaced';
import { lifespanOf, namesOf, summariesOfParticipations } from './views';
import { getWeavePassages } from './weave-passages';

/** The weave page's request: a comparison without a cursor, because the page reads every event. */
export type WeaveRequest = Omit<ComparisonRequest, 'cursor'>;

/** A life of the weave, in lane order: its names, whether it still goes on, and its undated events. */
export interface WeaveLife extends ReturnType<typeof namesOf> {
  readonly id: string;
  /** An ongoing life (a group or polity that still exists) has no end to draw. */
  readonly isOngoing: boolean;
  /** Its years in both calendars, or `null` when the release has no date for the life. */
  readonly lifespan: DateWords | null;
  /** The events of the life that have no calendar bound at all, so no place on the canvas. */
  readonly undated: number;
}

export interface Weave {
  readonly release: number;
  /** Every event of the selection, from every page of the comparison. */
  readonly comparison: ComparisonResponse;
  readonly lives: readonly WeaveLife[];
  /**
   * The events of the selection that have no calendar bound at all (so they are not in the
   * comparison), by title, and what the selected lives did in them. Their order in this list is
   * not a time order.
   */
  readonly undated: {
    readonly events: readonly EventSummary[];
    readonly participations: readonly ParticipationSummary[];
  };
  /**
   * The passages of the whole release and where they are placed, for the passage marker on
   * events and the bands (M56). They are the release's, whichever lives are selected.
   */
  readonly passages: WeavePassages;
}

/**
 * Every page of the comparison as one response: a page lists its own events and the period
 * bands, so the events are joined without repeats, and nothing is dropped (plan 9.7).
 */
async function wholeComparison(
  deps: PublicDeps,
  release: PublishedRelease,
  request: WeaveRequest,
  pageSize: number,
): Promise<ComparisonResponse> {
  let whole = await getComparison(deps, release, { ...request, cursor: undefined }, pageSize);
  while (whole.nextCursor !== null) {
    const next = await getComparison(
      deps,
      release,
      { ...request, cursor: whole.nextCursor },
      pageSize,
    );
    whole = {
      ...whole,
      events: [
        ...new Map([...whole.events, ...next.events].map((event) => [event.id, event])).values(),
      ],
      participations: [...whole.participations, ...next.participations],
      dateNotes: { ...whole.dateNotes, ...next.dateNotes },
      orderSummary: { ...whole.orderSummary, ...next.orderSummary },
      nextCursor: next.nextCursor,
    };
  }
  return whole;
}

/**
 * What the weave canvas draws (W3, M5): the whole comparison of the selected lives, their names,
 * and how many events of each have no date. Reads the release's own answers and nothing else
 * (invariant 9): the lives selected change what is listed, never an event's timing.
 */
export async function getWeave(
  deps: PublicDeps,
  release: PublishedRelease,
  request: WeaveRequest,
  pageSize = COMPARISON_PAGE_SIZE,
): Promise<Weave> {
  const { content } = deps.repos;
  const [comparison, entities, participations, unplaced, passages] = await Promise.all([
    wholeComparison(deps, release, request, pageSize),
    content.entities(release, request.entities),
    content.participations(release, request.entities),
    getUnplaced(deps, release, request.entities),
    getWeavePassages(deps, release),
  ]);
  const undatedIds = new Set(unplaced.groups.flatMap((group) => group.events.map((e) => e.id)));
  const lifespans = new Set(comparison.lanes.map((lane) => lane.lifespanEventId));
  const undatedEvents = unplaced.groups
    .flatMap((group) => group.events)
    .filter((event) => !lifespans.has(event.id))
    .sort((a, b) => compareText(a.title, b.title) || compareText(a.id, b.id));
  const lives = request.entities.flatMap((id) => {
    const entity = entities.find((candidate) => candidate.id === id);
    if (entity === undefined) {
      return [];
    }
    const own = new Set(
      participations.filter((row) => row.entity_id === id).map((row) => row.event_id),
    );
    const lane = comparison.lanes.find((candidate) => candidate.entityId === id);
    const lifespan = comparison.events.find((event) => event.id === lane?.lifespanEventId);
    return [
      {
        id,
        ...namesOf(entity),
        isOngoing: entity.version.is_ongoing,
        lifespan: lifespanOf(
          lifespan?.timing.start,
          lifespan?.timing.end,
          entity.version.is_ongoing,
        ),
        undated: [...own].filter((eventId) => undatedIds.has(eventId)).length,
      },
    ];
  });
  const shown = new Set(undatedEvents.map((event) => event.id));
  return {
    release: release.number,
    comparison,
    lives,
    undated: {
      events: undatedEvents,
      participations: await summariesOfParticipations(
        deps,
        participations.filter((row) => shown.has(row.event_id)),
      ),
    },
    passages,
  };
}
