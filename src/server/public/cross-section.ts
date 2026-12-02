import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { CalendarError, elapsedToYears } from '@/shared/calendar';
import type { CalendarId } from '@/shared/calendar';
import { assertNever } from '@/shared/helpers';
import { eventKindSchema } from '@/shared/model';
import type {
  CrossSectionAt,
  CrossSectionKnown,
  CrossSectionResponse,
  EventSummary,
  MembershipAnswer,
  NumrangeBounds,
  ParticipationSummary,
} from '@/shared/model';
import { parseRational, toNumrangeBounds } from '@/shared/timing';
import type { CrossSectionEntry, Cursor } from '@/shared/timing';

import type { PublicDeps } from './deps';
import { compareInTime, extentEndsBefore, extentsOverlap, isUnplaced, timeKeyOf } from './extent';
import { loadQueries } from './stored-graph';
import { summariesOf, summariesOfParticipations } from './views';

export interface CrossSectionRequest {
  /** The selected lives, in the order asked, without repeats. */
  readonly entities: readonly string[];
  readonly at: CrossSectionAt;
  readonly ages: 'lunar' | 'solar';
}

/** The calendar whose years an age is read in (lunar years are Hijri's, solar are Gregorian's). */
const AGE_CALENDAR = { lunar: 'hijri', solar: 'gregorian' } as const satisfies Record<
  CrossSectionRequest['ages'],
  CalendarId
>;

const atText = (at: CrossSectionAt): string => {
  switch (at.kind) {
    case 'event':
      return `event:${at.eventId}`;
    case 'instant':
      return `date:${at.at}`;
    case 'span':
      return `date:${at.from}..${at.to}`;
    default:
      return assertNever(at);
  }
};

function cursorOf(at: CrossSectionAt): Cursor {
  switch (at.kind) {
    case 'event':
      return at;
    case 'instant':
      return { kind: 'instant', at: parseRational(at.at) };
    case 'span':
      return { kind: 'span', from: parseRational(at.from), to: parseRational(at.to) };
    default:
      return assertNever(at);
  }
}

/** The cursor as the window it covers, for what is read off the resolved windows alone. */
function windowOf(at: Exclude<CrossSectionAt, { kind: 'event' }>): NumrangeBounds {
  return at.kind === 'instant'
    ? { lower: at.at, lowerInclusive: true, upper: at.at, upperInclusive: true }
    : { lower: at.from, lowerInclusive: true, upper: at.to, upperInclusive: false };
}

/**
 * The whole years an age allows in the chosen year type, rounded outward. The calendar has no
 * reading of an age before birth or beyond its range, and that is `null`, not an error.
 */
function yearsOf(age: NumrangeBounds, ages: CrossSectionRequest['ages']) {
  try {
    const { minYears, maxYears } = elapsedToYears(AGE_CALENDAR[ages], age);
    return { minYears, maxYears };
  } catch (error) {
    if (error instanceof CalendarError) {
      return null;
    }
    throw error;
  }
}

/**
 * What is entailed about a life whose lifespan the release has not placed (so no rule bears on
 * it): nothing. Its status is `possibly` and it has no age.
 */
const NOTHING_KNOWN = (isOngoing: boolean): CrossSectionKnown => ({
  bornByStart: false,
  bornAfterEnd: false,
  aliveAtStart: isOngoing ? null : false,
  diedBeforeStart: isOngoing ? null : false,
});

/** The nearest events before and after a date that no event of the lives may be on (plan 9.3). */
function nearestOf(
  at: Exclude<CrossSectionAt, { kind: 'event' }>,
  candidates: readonly PublicResolvedEvent[],
): { above: PublicResolvedEvent | null; below: PublicResolvedEvent | null } | null {
  const cursor = windowOf(at);
  if (candidates.some((event) => extentsOverlap(event.possibleExtent, cursor))) {
    return null;
  }
  // None overlaps the cursor, so each lies wholly before it or wholly after it.
  const before = candidates.filter(
    (event) => cursor.lower !== null && extentEndsBefore(event.possibleExtent, cursor.lower),
  );
  const after = candidates.filter((event) => !before.includes(event));
  const upperKey = (event: PublicResolvedEvent) => ({
    bound: event.possibleExtent.upper,
    eventId: event.eventId,
  });
  // The last before it, and the first after it, in the order of time and then event id.
  const above = [...before].sort((a, b) => compareInTime(upperKey(a), upperKey(b))).pop();
  const [below] = after.sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  return { above: above ?? null, below: below ?? null };
}

/**
 * `GET /r/{release}/cross-section?entities=&at=&ages=` (plan 9.3, 9.4): each life's status,
 * age, and roles at the cursor, straight from the engine's queries over the release's stored
 * graphs, and the offices, residences, and periods that definitely or possibly contain it.
 * Nothing is re-derived: a life or an event the release has not placed is `possibly`, never an
 * error, and an unknown life or event is a 404.
 */
export async function getCrossSection(
  deps: PublicDeps,
  release: PublishedRelease,
  request: CrossSectionRequest,
): Promise<CrossSectionResponse> {
  const { content, timing } = deps.repos;
  const found = await content.entities(release, request.entities);
  const lives = request.entities.map((id) => {
    const life = found.find((candidate) => candidate.id === id);
    if (life === undefined) {
      throw new AppError('not_found', `The life ${id} is not in this release.`);
    }
    return life;
  });
  const participations = await content.participations(release, request.entities);
  const cursorEventId = request.at.kind === 'event' ? request.at.eventId : undefined;
  const periodIds = await content.eventIdsOfClass(release, 'period');
  const eventIds = [
    ...new Set([
      ...lives.map((life) => life.lifespan_event_id),
      ...participations.map((row) => row.event_id),
      ...periodIds,
      ...(cursorEventId === undefined ? [] : [cursorEventId]),
    ]),
  ];
  const [rows, resolved] = await Promise.all([
    content.eventSummaries(release, eventIds),
    timing.resolved(release, eventIds),
  ]);
  const placed = new Map(resolved.map((event) => [event.eventId, event]));
  if (
    cursorEventId !== undefined &&
    (!placed.has(cursorEventId) || !rows.some((row) => row.event_id === cursorEventId))
  ) {
    throw new AppError('not_found', 'The event is not in this release.');
  }

  // The events of a class that the lives take part in (periods: the whole release), in time order.
  const classOf = new Map(rows.map((row) => [row.event_id, row.display_class]));
  const inClass = (displayClass: string, ids: Iterable<string>): PublicResolvedEvent[] =>
    [...new Set(ids)]
      .flatMap((id) => (classOf.get(id) === displayClass ? (placed.get(id) ?? []) : []))
      .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  const takenPartIn = participations.map((row) => row.event_id);
  const offices = inClass('tenure', takenPartIn);
  const residences = inClass('residence', takenPartIn);
  const eras = inClass('period', periodIds);

  // Only the components these questions touch are read; across them the engine goes through
  // the calendar origin.
  const solvable = lives.filter((life) => placed.has(life.lifespan_event_id));
  const componentIds = new Set(
    [
      ...(cursorEventId === undefined ? [] : [cursorEventId]),
      ...solvable.map((life) => life.lifespan_event_id),
      ...[...offices, ...residences, ...eras].map((event) => event.eventId),
    ].flatMap((id) => placed.get(id)?.componentResultId ?? []),
  );
  const { queries } = await loadQueries(deps, release, [...componentIds], {
    events: rows.map((row) => ({ id: row.event_id, kind: eventKindSchema.parse(row.kind) })),
    entities: solvable.map((life) => ({
      id: life.id,
      lifespanEventId: life.lifespan_event_id,
      isOngoing: life.version.is_ongoing,
    })),
    participations: participations.map((row) => ({
      entityId: row.entity_id,
      eventId: row.event_id,
      roleKey: row.role_key,
    })),
  });

  const cursor = cursorOf(request.at);
  const engine = new Map(
    queries
      .crossSection(
        cursor,
        solvable.map((life) => life.id),
      )
      .map((entry) => [entry.entityId, entry]),
  );
  // What a period or tenure is to the cursor does not depend on who asks.
  const membershipOf = new Map<string, MembershipAnswer>(
    [...offices, ...residences, ...eras].map((event) => [
      event.eventId,
      queries.membership(cursor, event.eventId),
    ]),
  );
  const containing = (candidates: readonly PublicResolvedEvent[], entityId?: string) =>
    candidates.flatMap((event) => {
      const membership = membershipOf.get(event.eventId);
      const takesPart =
        entityId === undefined ||
        participations.some((row) => row.entity_id === entityId && row.event_id === event.eventId);
      return membership === undefined || membership === 'not' || !takesPart
        ? []
        : [{ eventId: event.eventId, membership }];
    });
  const era = containing(eras);

  const marks: ParticipationSummary[] =
    cursorEventId === undefined
      ? []
      : await summariesOfParticipations(
          deps,
          participations.filter((row) => row.event_id === cursorEventId),
        );
  const entries = lives.map((life) => {
    const entry: CrossSectionEntry | undefined = engine.get(life.id);
    const mine = marks.filter((mark) => mark.entityId === life.id);
    const age = entry?.age ?? null;
    const seconds = age === null ? null : toNumrangeBounds(age);
    return {
      entityId: life.id,
      status: entry?.status ?? ('possibly' as const),
      known: entry?.known ?? NOTHING_KNOWN(life.version.is_ongoing),
      age: seconds === null ? null : { seconds, years: yearsOf(seconds, request.ages) },
      // As the engine lists its roles.
      roles:
        entry === undefined
          ? mine
          : entry.roles.flatMap((role) => mine.find((mark) => mark.role === role) ?? []),
      office: containing(offices, life.id),
      residence: containing(residences, life.id),
      era,
    };
  });

  const nearest =
    request.at.kind === 'event'
      ? null
      : nearestOf(
          request.at,
          inClass('event', takenPartIn).filter((event) => !isUnplaced(event)),
        );
  // The offices, residences, and periods the entries name are listed once, with the nearest events.
  const listed = new Set(
    entries.flatMap((entry) =>
      [...entry.office, ...entry.residence, ...entry.era].map((item) => item.eventId),
    ),
  );
  const nearestIds = [nearest?.above, nearest?.below].flatMap((event) => event?.eventId ?? []);
  const summaries = await summariesOf(
    deps,
    release,
    resolved
      .filter((event) => listed.has(event.eventId) || nearestIds.includes(event.eventId))
      .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b))),
    rows,
  );
  const summaryOf = (event: PublicResolvedEvent | null | undefined): EventSummary | null =>
    summaries.find((summary) => summary.id === event?.eventId) ?? null;

  return {
    release: release.number,
    at: atText(request.at),
    ages: request.ages,
    entries,
    events: summaries.filter((summary) => listed.has(summary.id)),
    nearest:
      nearest === null
        ? null
        : { above: summaryOf(nearest.above), below: summaryOf(nearest.below) },
  };
}
