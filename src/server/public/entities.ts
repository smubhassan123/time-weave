import 'server-only';

import { AppError } from '@/server/http';
import type { EntityRecord } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { entityNamesSchema, entityTypeSchema, extentWithin, extentsOverlap } from '@/shared/model';
import type { ContentsOrder, ContentsResponse, EntityResponse, EventSummary } from '@/shared/model';
import { pointId } from '@/shared/timing';

import type { PublicDeps } from './deps';
import { compareInTime, isUnplaced, timeKeyOf } from './extent';
import { boundRuns, inLifeOrder, tiedComponents } from './life-order';
import { renderStored } from './rich-text';
import { listedSources } from './sources';
import { loadQueries } from './stored-graph';
import type { StoredQueries } from './stored-graph';
import { chapterClasses, loadTimings, summariesOfParticipations, summaryOf } from './views';

async function findEntity(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<EntityRecord> {
  const [entity] = await deps.repos.content.entities(release, [id]);
  if (entity === undefined) {
    throw new AppError('not_found', 'That life is not in this release.');
  }
  return entity;
}

/** The entity's events, in time order, with those of a class kept apart. */
async function eventsOf(
  deps: PublicDeps,
  release: PublishedRelease,
  entity: Pick<EntityRecord, 'lifespan_event_id'>,
  eventIds: readonly string[],
) {
  const rows = await deps.repos.content.eventSummaries(release, [
    entity.lifespan_event_id,
    ...eventIds,
  ]);
  const resolved = await deps.repos.timing.resolved(
    release,
    rows.map((row) => row.event_id),
  );
  return { rows, resolved };
}

/**
 * `GET /r/{release}/entities/{id}` (plan 9.5): the entity's summary and names, its lifespan,
 * phases and tenures (as events with their timing), and every participation as a mark.
 */
export async function getEntity(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<EntityResponse> {
  const entity = await findEntity(deps, release, id);
  const participations = await deps.repos.content.participations(release, [id]);
  const { rows, resolved } = await eventsOf(deps, release, entity, [
    ...new Set(participations.map((row) => row.event_id)),
  ]);
  const wanted = new Set(
    rows
      .filter(
        (row) => row.event_id === entity.lifespan_event_id || chapterClasses.has(row.display_class),
      )
      .map((row) => row.event_id),
  );
  const shown = resolved
    .filter((event) => wanted.has(event.eventId))
    .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  const timings = await loadTimings(deps, release, shown);
  const summaries = shown.flatMap((event) => {
    const row = rows.find((candidate) => candidate.event_id === event.eventId);
    const timing = timings.get(event.eventId);
    return row === undefined || timing === undefined ? [] : [summaryOf(row, timing)];
  });
  const lifespan = summaries.find((summary) => summary.id === entity.lifespan_event_id);
  if (lifespan === undefined) {
    throw new RangeError(
      `The lifespan of ${id} is not resolved in release ${String(release.number)}`,
    );
  }

  const [[aboutHtml], marks, sources] = await Promise.all([
    renderStored(deps, release, [
      {
        field: 'about',
        doc: entity.version.about,
        schemaVersion: entity.version.about_schema_version,
        refs: entity.version.about_refs,
      },
    ]),
    summariesOfParticipations(deps, participations),
    deps.repos.content.sourcesOf(release, [
      { type: 'entity', id, revision: entity.version.revision },
    ]),
  ]);

  return {
    release: release.number,
    entity: {
      id,
      slug: entity.slug,
      type: entityTypeSchema.parse(entity.entity_type),
      displayName: entity.version.display_name,
      names: entityNamesSchema.parse(entity.version.names),
      aliases: entity.version.aliases,
      summary: entity.version.summary,
      aboutHtml: aboutHtml ?? null,
      isOngoing: entity.version.is_ongoing,
      honorificKey: entity.version.honorific_key,
      avatarKey: entity.version.avatar_key,
    },
    lifespan,
    phases: summaries.filter((summary) => summary.displayClass === 'phase'),
    tenures: summaries.filter((summary) => summary.displayClass === 'tenure'),
    participations: marks,
    sources: await listedSources(deps, release, sources.get(`entity:${id}`) ?? [], [
      entity.version.about_refs,
    ]),
  };
}

/** Whether `outer` is entailed to contain `inner`: `outer.start <= inner.start` and `inner.end <= outer.end`. */
function contains(stored: StoredQueries | undefined, outer: string, inner: string): boolean {
  const [start, end] = [pointId(outer, 'start'), pointId(outer, 'end')];
  const [innerStart, innerEnd] = [pointId(inner, 'start'), pointId(inner, 'end')];
  return (
    stored !== undefined &&
    [start, end, innerStart, innerEnd].every(stored.hasPoint) &&
    stored.queries.entails(start, innerStart, false) &&
    stored.queries.entails(innerEnd, end, false)
  );
}

/** Whether `a` is entailed to share a stretch of time with `b`: each starts strictly before the other ends. */
function overlaps(stored: StoredQueries | undefined, a: string, b: string): boolean {
  const [start, end] = [pointId(a, 'start'), pointId(a, 'end')];
  const [otherStart, otherEnd] = [pointId(b, 'start'), pointId(b, 'end')];
  return (
    stored !== undefined &&
    [start, end, otherStart, otherEnd].every(stored.hasPoint) &&
    stored.queries.entails(start, otherEnd, true) &&
    stored.queries.entails(otherStart, end, true)
  );
}

/** Whether `outer` certainly holds `inner`, as a chapter or a period says it. */
type Holds = (outer: PublicResolvedEvent, inner: PublicResolvedEvent) => boolean;

/** A chapter holds an event only when the engine entails it. */
const chapterHolds =
  (stored: StoredQueries | undefined): Holds =>
  (outer, inner) =>
    contains(stored, outer.eventId, inner.eventId);

/**
 * A period holds an event when the engine entails it, or when the whole window the event may
 * fall in lies inside the period's: a period is a stretch of the calendar, whoever took part.
 */
const periodHolds =
  (stored: StoredQueries | undefined): Holds =>
  (outer, inner) =>
    extentWithin(inner.possibleExtent, outer.possibleExtent) ||
    contains(stored, outer.eventId, inner.eventId);

/**
 * The chapters that may contain each event: those with a window that allows it, and (for an
 * event in the same component as the chapter) those the graph may say so about. The graphs are
 * read only for these.
 */
function possibleChapters(
  events: readonly PublicResolvedEvent[],
  chapters: readonly PublicResolvedEvent[],
): Map<string, PublicResolvedEvent[]> {
  return new Map(
    events.map((event) => [
      event.eventId,
      chapters.filter(
        (chapter) =>
          chapter.eventId !== event.eventId &&
          (chapter.componentResultId === event.componentResultId ||
            extentWithin(event.possibleExtent, chapter.possibleExtent)),
      ),
    ]),
  );
}

/** The graph components that deciding `possible` needs: an event's own and its candidates'. */
function chapterComponents(
  events: readonly PublicResolvedEvent[],
  possible: ReadonlyMap<string, readonly PublicResolvedEvent[]>,
): string[] {
  return events.flatMap((event) => {
    const candidates = possible.get(event.eventId) ?? [];
    return candidates.length === 0
      ? []
      : [event.componentResultId, ...candidates.map((chapter) => chapter.componentResultId)];
  });
}

/**
 * The chapter (or period) each event lies in: the innermost one the engine ENTAILS it is inside
 * (plan 9.4), or that `holds` says so for sure. One that may contain the event but is not known
 * to is not a chapter of it: the answer is `null`, never a guess (invariant 11).
 */
function chaptersOf(
  events: readonly PublicResolvedEvent[],
  possible: ReadonlyMap<string, readonly PublicResolvedEvent[]>,
  holds: Holds,
): Map<string, string> {
  const found = new Map<string, string>();
  for (const event of events) {
    const inside = (possible.get(event.eventId) ?? []).filter((chapter) => holds(chapter, event));
    const innermost = inside.find((chapter) =>
      inside.every((other) => other.eventId === chapter.eventId || !holds(chapter, other)),
    );
    if (innermost !== undefined) {
      found.set(event.eventId, innermost.eventId);
    }
  }
  return found;
}

/**
 * `GET /r/{release}/entities/{id}/contents?order=time|telling&path=` (plan 2.7): the chapters
 * of a life, the periods of history, and the life's events.
 *
 * - `time`: events by earliest bound, then latest bound, then the order the engine entails
 *   among events whose bounds tie, then the order they were created, and the id only between
 *   events created at the same instant (`life-order.ts`). An event with no calendar bound at
 *   all is not in time order, so it is listed in `unplaced` and stays reachable.
 * - `telling`: the steps of the reading path whose perspective is this entity, in the path's
 *   order (`path` picks one when there are several, else the first by id).
 *
 * The chapters and the periods are always in time order, and a period is not one of the events
 * listed (it is a heading, as a chapter is). Periods are a second set of candidates for the
 * same search as chapters (`possibleChapters`, `chaptersOf`), with a wider test of what they
 * certainly hold (`periodHolds`). One read of the stored graphs serves the order of tied events
 * and the chapters and periods each event lies in.
 */
export async function getContents(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
  options: { order: ContentsOrder; path: string | undefined },
): Promise<ContentsResponse> {
  const entity = await findEntity(deps, release, id);
  const [participations, periodIdList] = await Promise.all([
    deps.repos.content.participations(release, [id]),
    deps.repos.content.eventIdsOfClass(release, 'period'),
  ]);
  const path =
    options.order === 'telling' ? await tellingPath(deps, release, id, options.path) : undefined;
  const eventIds = [
    ...new Set([
      ...participations.map((row) => row.event_id),
      ...(path?.items.map((item) => item.event_id) ?? []),
      ...periodIdList,
    ]),
  ];
  const [{ rows, resolved }, createdAt] = await Promise.all([
    eventsOf(deps, release, entity, eventIds),
    deps.repos.content.eventCreation([entity.lifespan_event_id, ...eventIds]),
  ]);
  const chapterRows = resolved.filter((event) =>
    rows.some((row) => row.event_id === event.eventId && chapterClasses.has(row.display_class)),
  );
  const chapterIds = new Set(chapterRows.map((chapter) => chapter.eventId));
  // A period with no calendar bound holds nothing, so it is not one of the response's periods.
  const periodIds = new Set(periodIdList);
  const periodRows = resolved.filter((event) => periodIds.has(event.eventId) && !isUnplaced(event));
  // An event's open side is read as the life's: it is read within the life.
  const life = resolved.find((event) => event.eventId === entity.lifespan_event_id)
    ?.possibleExtent ?? { lower: null, upper: null };
  const chapterRuns = boundRuns(chapterRows, createdAt, life);
  const periodRuns = boundRuns(periodRows, createdAt, life);
  const listedRuns =
    path === undefined
      ? boundRuns(
          resolved.filter(
            (event) =>
              !chapterIds.has(event.eventId) &&
              !periodIds.has(event.eventId) &&
              event.eventId !== entity.lifespan_event_id,
          ),
          createdAt,
          life,
        )
      : [];
  const listedInput =
    path === undefined
      ? listedRuns.flat()
      : path.items.flatMap((item) => {
          const event = resolved.find((candidate) => candidate.eventId === item.event_id);
          return event === undefined ? [] : [event];
        });
  const possible = possibleChapters(listedInput, chapterRows);
  const possiblePeriods = possibleChapters(listedInput, periodRows);
  // A chapter may share a stretch of time with the periods whose windows meet its own.
  const nearPeriods = new Map(
    chapterRows.map((chapter) => [
      chapter.eventId,
      periodRows.filter((period) => extentsOverlap(chapter.possibleExtent, period.possibleExtent)),
    ]),
  );
  const components = new Set([
    ...tiedComponents(chapterRuns),
    ...tiedComponents(periodRuns),
    ...tiedComponents(listedRuns),
    ...chapterComponents(listedInput, possible),
    ...chapterComponents(listedInput, possiblePeriods),
    ...chapterComponents(chapterRows, nearPeriods),
  ]);
  const [stored, timings, marks] = await Promise.all([
    components.size === 0 ? undefined : loadQueries(deps, release, [...components]),
    loadTimings(deps, release, [...chapterRows, ...periodRows, ...listedInput]),
    summariesOfParticipations(deps, participations),
  ]);
  const chapters = inLifeOrder(chapterRuns, stored);
  const periods = inLifeOrder(periodRuns, stored);
  const listed = path === undefined ? inLifeOrder(listedRuns, stored) : listedInput;
  const chapterOf = chaptersOf(listed, possible, chapterHolds(stored));
  const periodOf = chaptersOf(listed, possiblePeriods, periodHolds(stored));
  const periodsOfChapter = (chapter: PublicResolvedEvent): string[] =>
    periods
      .filter(
        (period) =>
          nearPeriods.get(chapter.eventId)?.includes(period) === true &&
          (periodHolds(stored)(period, chapter) ||
            overlaps(stored, period.eventId, chapter.eventId)),
      )
      .map((period) => period.eventId);
  const summarize = (event: PublicResolvedEvent): EventSummary[] => {
    const row = rows.find((candidate) => candidate.event_id === event.eventId);
    const timing = timings.get(event.eventId);
    return row === undefined || timing === undefined ? [] : [summaryOf(row, timing)];
  };
  const itemOf = (event: PublicResolvedEvent) =>
    summarize(event).map((summary) => ({
      ...summary,
      chapterId: chapterOf.get(event.eventId) ?? null,
      periodId: periodOf.get(event.eventId) ?? null,
      participations: marks.filter((mark) => mark.eventId === event.eventId),
    }));

  return {
    release: release.number,
    entityId: id,
    order: options.order,
    pathId: path?.path_id ?? null,
    chapters: chapters.flatMap((chapter) =>
      summarize(chapter).map((summary) => ({ ...summary, periodIds: periodsOfChapter(chapter) })),
    ),
    periods: periods.flatMap(summarize),
    items: listed.filter((event) => path !== undefined || !isUnplaced(event)).flatMap(itemOf),
    unplaced: path === undefined ? listed.filter(isUnplaced).flatMap(itemOf) : [],
  };
}

async function tellingPath(
  deps: PublicDeps,
  release: PublishedRelease,
  entityId: string,
  pathId: string | undefined,
) {
  const paths = await deps.repos.content.pathsOfPerspective(release, entityId);
  const path =
    pathId === undefined ? paths[0] : paths.find((candidate) => candidate.path_id === pathId);
  if (path === undefined) {
    throw new AppError('not_found', 'This life has no reading path of its own in this release.');
  }
  return path;
}
