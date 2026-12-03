import 'server-only';

import { AppError } from '@/server/http';
import type { EntityRecord } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicResolvedEvent } from '@/server/repo/public-timing';
import { entityNamesSchema, entityTypeSchema } from '@/shared/model';
import type { ContentsOrder, ContentsResponse, EntityResponse, EventSummary } from '@/shared/model';
import { pointId } from '@/shared/timing';

import type { PublicDeps } from './deps';
import { compareInTime, extentWithin, isUnplaced, timeKeyOf } from './extent';
import { renderStored } from './rich-text';
import { loadQueries } from './stored-graph';
import type { StoredQueries } from './stored-graph';
import { loadTimings, sourceOf, summariesOfParticipations, summaryOf } from './views';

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

/** The display classes whose events are the chapters of a life, not events to read in it. */
export const chapterClasses: ReadonlySet<string> = new Set(['phase', 'tenure']);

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

  const [[bodyHtml], marks, sources] = await Promise.all([
    renderStored(deps, release, [
      {
        field: 'story',
        doc: entity.version.body,
        schemaVersion: entity.version.body_schema_version,
        refs: entity.version.body_refs,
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
      bodyHtml: bodyHtml ?? null,
      isOngoing: entity.version.is_ongoing,
      honorificKey: entity.version.honorific_key,
    },
    lifespan,
    phases: summaries.filter((summary) => summary.displayClass === 'phase'),
    tenures: summaries.filter((summary) => summary.displayClass === 'tenure'),
    participations: marks,
    sources: (sources.get(`entity:${id}`) ?? []).map(sourceOf),
  };
}

/** Whether `outer` is entailed to contain `inner`: `outer.start <= inner.start` and `inner.end <= outer.end`. */
function contains(stored: StoredQueries, outer: string, inner: string): boolean {
  const [start, end] = [pointId(outer, 'start'), pointId(outer, 'end')];
  const [innerStart, innerEnd] = [pointId(inner, 'start'), pointId(inner, 'end')];
  return (
    [start, end, innerStart, innerEnd].every(stored.hasPoint) &&
    stored.queries.entails(start, innerStart, false) &&
    stored.queries.entails(innerEnd, end, false)
  );
}

/**
 * The chapter each event lies in: the innermost chapter the engine ENTAILS it is inside (plan
 * 9.4). A chapter that may contain the event but is not entailed to is not a chapter of it: the
 * answer is `null`, never a guess (invariant 11). The graphs are read only for events and
 * chapters whose windows could allow containment.
 */
async function chaptersOf(
  deps: PublicDeps,
  release: PublishedRelease,
  events: readonly PublicResolvedEvent[],
  chapters: readonly PublicResolvedEvent[],
): Promise<Map<string, string>> {
  const possible = new Map(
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
  const components = new Set(
    events.flatMap((event) => {
      const candidates = possible.get(event.eventId) ?? [];
      return candidates.length === 0
        ? []
        : [event.componentResultId, ...candidates.map((chapter) => chapter.componentResultId)];
    }),
  );
  if (components.size === 0) {
    return new Map();
  }
  const stored = await loadQueries(deps, release, [...components]);
  const found = new Map<string, string>();
  for (const event of events) {
    const inside = (possible.get(event.eventId) ?? []).filter((chapter) =>
      contains(stored, chapter.eventId, event.eventId),
    );
    const innermost = inside.find((chapter) =>
      inside.every(
        (other) =>
          other.eventId === chapter.eventId || !contains(stored, chapter.eventId, other.eventId),
      ),
    );
    if (innermost !== undefined) {
      found.set(event.eventId, innermost.eventId);
    }
  }
  return found;
}

/**
 * `GET /r/{release}/entities/{id}/contents?order=time|telling&path=` (plan 2.7): the chapters
 * of a life and its events.
 *
 * - `time`: events by earliest bound, then id. An event with no calendar bound at all is not
 *   in time order, so it is listed in `unplaced` and stays reachable.
 * - `telling`: the steps of the reading path whose perspective is this entity, in the path's
 *   order (`path` picks one when there are several, else the first by id).
 */
export async function getContents(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
  options: { order: ContentsOrder; path: string | undefined },
): Promise<ContentsResponse> {
  const entity = await findEntity(deps, release, id);
  const participations = await deps.repos.content.participations(release, [id]);
  const path =
    options.order === 'telling' ? await tellingPath(deps, release, id, options.path) : undefined;
  const eventIds = [
    ...new Set([
      ...participations.map((row) => row.event_id),
      ...(path?.items.map((item) => item.event_id) ?? []),
    ]),
  ];
  const { rows, resolved } = await eventsOf(deps, release, entity, eventIds);
  const chapterRows = resolved.filter((event) =>
    rows.some((row) => row.event_id === event.eventId && chapterClasses.has(row.display_class)),
  );
  const chapters = chapterRows.sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)));
  const chapterIds = new Set(chapters.map((chapter) => chapter.eventId));

  const listed =
    path === undefined
      ? resolved
          .filter(
            (event) => !chapterIds.has(event.eventId) && event.eventId !== entity.lifespan_event_id,
          )
          .sort((a, b) => compareInTime(timeKeyOf(a), timeKeyOf(b)))
      : path.items.flatMap((item) => {
          const event = resolved.find((candidate) => candidate.eventId === item.event_id);
          return event === undefined ? [] : [event];
        });
  const [timings, chapterOf, marks] = await Promise.all([
    loadTimings(deps, release, [...chapters, ...listed]),
    chaptersOf(deps, release, listed, chapters),
    summariesOfParticipations(deps, participations),
  ]);
  const summarize = (event: PublicResolvedEvent): EventSummary[] => {
    const row = rows.find((candidate) => candidate.event_id === event.eventId);
    const timing = timings.get(event.eventId);
    return row === undefined || timing === undefined ? [] : [summaryOf(row, timing)];
  };
  const itemOf = (event: PublicResolvedEvent) =>
    summarize(event).map((summary) => ({
      ...summary,
      chapterId: chapterOf.get(event.eventId) ?? null,
      participations: marks.filter((mark) => mark.eventId === event.eventId),
    }));

  return {
    release: release.number,
    entityId: id,
    order: options.order,
    pathId: path?.path_id ?? null,
    chapters: chapters.flatMap(summarize),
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
