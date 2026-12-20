import 'server-only';

import { z } from 'zod';

import { AppError } from '@/server/http';
import type {
  ParticipantFilters,
  ParticipantPosition,
  ReleasedParticipation,
} from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { searchTextOf } from '@/server/rich-text-lookup';
import { CENTRAL_FIGURE_ROLE, centralFigureOf } from '@/shared/conventions';
import {
  PARTICIPANT_PAGE_SIZE,
  derivationSchema,
  displayClassSchema,
  eventKindSchema,
  idSchema,
} from '@/shared/model';
import type {
  Composition,
  EventResponse,
  ParticipantsPage,
  ParticipantsQuery,
  ParticipantsResponse,
} from '@/shared/model';

import { decodeCursor, encodeCursor } from './cursor';
import type { PublicDeps } from './deps';
import { passagesOfEvent } from './passages';
import { renderStored } from './rich-text';
import { listedSources } from './sources';
import { participantEntityOf, summariesOfParticipations, timingOf } from './views';

const positionSchema = z.strictObject({
  editorialOrder: z.int(),
  entityId: idSchema,
  participationId: idSchema,
});

/** What makes one participants list: its event, the role and text it keeps, and who it leaves out. */
interface ListSelection {
  readonly eventId: string;
  readonly role: string | undefined;
  /** The normalized search text. */
  readonly query: string | undefined;
  /** The perspective entity, whose participations the page shows apart. */
  readonly exclude: string | undefined;
}

/** The scope of the list's cursors: all of it, so a cursor only continues the list it came from. */
export const participantsScope = (list: ListSelection): string =>
  `participants:${JSON.stringify([list.eventId, list.role ?? null, list.query ?? null, list.exclude ?? null])}`;

const filtersOf = (list: ListSelection): ParticipantFilters => ({
  ...(list.role === undefined ? {} : { role: list.role }),
  ...(list.query === undefined ? {} : { query: list.query }),
});

/** A page of participants (summaries and the entities they name) and the cursor for the next one, if any. */
async function participantsPage(
  deps: PublicDeps,
  release: PublishedRelease,
  list: ListSelection,
  after: ParticipantPosition | undefined,
): Promise<ParticipantsPage> {
  const found = await deps.repos.content.participants(release, list.eventId, {
    limit: PARTICIPANT_PAGE_SIZE + 1,
    filters: filtersOf(list),
    ...(list.exclude === undefined ? {} : { exclude: list.exclude }),
    ...(after === undefined ? {} : { after }),
  });
  const page: ReleasedParticipation[] = found.items.slice(0, PARTICIPANT_PAGE_SIZE);
  const last = page[page.length - 1];
  const [items, entities] = await Promise.all([
    summariesOfParticipations(deps, page),
    deps.repos.content.entities(release, [...new Set(page.map((row) => row.entity_id))]),
  ]);
  return {
    items,
    entities: entities.map(participantEntityOf),
    total: found.total,
    nextCursor:
      found.items.length > PARTICIPANT_PAGE_SIZE && last !== undefined
        ? encodeCursor(deps.cursorKey, {
            release: release.number,
            scope: participantsScope(list),
            position: {
              editorialOrder: last.editorial_order,
              entityId: last.entity_id,
              participationId: last.participation_id,
            },
          })
        : null,
  };
}

/**
 * The person the event opens read as when the reader chose no one: its one central figure
 * (M51, plan 2.9), or `null` when it has none or two. Only participations the release pins are read.
 */
export async function getDefaultPerspective(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
): Promise<string | null> {
  const { items } = await deps.repos.content.participants(release, eventId, {
    limit: 2,
    filters: { role: CENTRAL_FIGURE_ROLE },
  });
  return centralFigureOf(items.map((row) => ({ entityId: row.entity_id, roleKey: row.role_key })));
}

/**
 * Who is in the event, whatever the filters: the participations by role in the author's order,
 * and how many of them are of people and how many of groups (a polity or a tribe).
 */
export async function compositionOf(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  exclude: string | undefined,
): Promise<Composition> {
  const counts = await deps.repos.content.participantCounts(release, eventId, exclude);
  const roles = await deps.repos.content.roles(counts.map((count) => count.role_key));
  const byRole = new Map<string, { count: number; first: number }>();
  for (const { role_key, n, first_order } of counts) {
    const soFar = byRole.get(role_key);
    byRole.set(role_key, {
      count: (soFar?.count ?? 0) + n,
      first: Math.min(soFar?.first ?? first_order, first_order),
    });
  }
  const people = counts
    .filter((count) => count.entity_type === 'person')
    .reduce((sum, count) => sum + count.n, 0);
  return {
    people,
    groups: counts.reduce((sum, count) => sum + count.n, 0) - people,
    roles: [...byRole]
      .map(([role, { count, first }]) => ({
        role,
        roleLabel: roles.get(role)?.label ?? role,
        count,
        first,
      }))
      .sort((a, b) => a.first - b.first || a.role.localeCompare(b.role))
      .map(({ role, roleLabel, count }) => ({ role, roleLabel, count })),
  };
}

async function resolvedOf(deps: PublicDeps, release: PublishedRelease, eventId: string) {
  const [resolved] = await deps.repos.timing.resolved(release, [eventId]);
  if (resolved === undefined) {
    throw new AppError('not_found', 'That event is not in this release.');
  }
  return resolved;
}

/**
 * `GET /r/{release}/events/{id}?perspective=` (plan 2.9, 9.5): the perspective entity's
 * participations with their narratives first, then the event's shared content, then the first
 * page of the other participants (roles and headlines only). The timing is the same in every
 * perspective. An entity that does not take part in the event is the neutral view.
 */
export async function getEvent(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  perspectiveId: string | undefined,
): Promise<EventResponse> {
  const { content, timing } = deps.repos;
  // The three reads wait on nothing but the ids, so they go out together.
  const [detail, resolved, own] = await Promise.all([
    content.eventDetail(release, eventId),
    resolvedOf(deps, release, eventId),
    perspectiveId === undefined
      ? Promise.resolve([])
      : content.participations(release, [perspectiveId], eventId),
  ]);
  if (detail === null) {
    throw new AppError('not_found', 'That event is not in this release.');
  }
  const exclude = own.length === 0 ? undefined : perspectiveId;

  const [explanations, narratives, place, sources, participants, composition, attached, passages] =
    await Promise.all([
      timing.explanations(release, [resolved]),
      content.narratives(
        release,
        own.map((row) => row.participation_id),
      ),
      detail.place_id === null ? [] : content.places(release, [detail.place_id]),
      content.sourcesOf(release, [
        { type: 'event', id: eventId, revision: detail.revision },
        ...own.map((row) => ({
          type: 'participation' as const,
          id: row.participation_id,
          revision: row.revision,
        })),
      ]),
      participantsPage(
        deps,
        release,
        { eventId, role: undefined, query: undefined, exclude },
        undefined,
      ),
      compositionOf(deps, release, eventId, exclude),
      content.eventAttachments(eventId, detail.revision),
      passagesOfEvent(deps, release, eventId),
    ]);

  const [bodyHtml, ...narrativeHtml] = await renderStored(
    deps,
    release,
    [
      {
        field: 'story',
        doc: detail.body,
        schemaVersion: detail.body_schema_version,
        refs: detail.body_refs,
      },
      ...own.map((row) => {
        const stored = narratives.find(
          (narrative) => narrative.participation_id === row.participation_id,
        );
        return {
          field: 'account' as const,
          doc: stored?.narrative ?? null,
          schemaVersion: stored?.narrative_schema_version ?? null,
          refs: stored?.narrative_refs ?? null,
        };
      }),
    ],
    exclude,
  );
  const marks = await summariesOfParticipations(deps, own);
  const eventSources = await listedSources(deps, release, sources.get(`event:${eventId}`) ?? [], [
    detail.body_refs,
  ]);
  const partSources = await Promise.all(
    own.map((row) =>
      listedSources(deps, release, sources.get(`participation:${row.participation_id}`) ?? [], [
        narratives.find((narrative) => narrative.participation_id === row.participation_id)
          ?.narrative_refs ?? null,
      ]),
    ),
  );

  const [placeRecord] = place;
  return {
    release: release.number,
    perspective:
      exclude === undefined
        ? null
        : {
            entityId: exclude,
            participations: marks.map((mark, index) => ({
              ...mark,
              narrativeHtml: narrativeHtml[index] ?? null,
              sources: partSources[index] ?? [],
            })),
          },
    event: {
      id: eventId,
      slug: detail.slug,
      title: detail.title,
      titleAr: detail.title_ar,
      kind: eventKindSchema.parse(detail.kind),
      displayClass: displayClassSchema.parse(detail.display_class),
      summary: detail.summary,
      bodyHtml: bodyHtml ?? null,
      look: detail.look,
      attachments: attached.map((file) => ({
        assetId: file.asset_id,
        mediaType: file.media_type,
        caption: file.caption,
      })),
      place:
        placeRecord === undefined
          ? null
          : {
              id: placeRecord.place_id,
              name: placeRecord.name,
              originalScriptName: placeRecord.original_script_name,
              approxLat: placeRecord.approx_lat,
              approxLon: placeRecord.approx_lon,
            },
      timing: timingOf(resolved, explanations),
      explanations: explanations.map((explanation) => ({
        id: explanation.id,
        endpoint: explanation.endpoint,
        side: explanation.side,
        derivation: explanation.chain === null ? null : derivationSchema.parse(explanation.chain),
      })),
      sources: eventSources,
      passages,
    },
    participants,
    composition,
  };
}

/**
 * `GET /r/{release}/events/{id}/participants?cursor=&role=&q=&exclude=`: the first page of the
 * list those filters make, or the page a cursor names. The cursor is bound to this release, this
 * event, and every filter (the role, the search text, the entity left out), so it cannot be
 * replayed anywhere else or with other filters.
 */
export async function getParticipants(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  query: ParticipantsQuery,
): Promise<ParticipantsResponse> {
  const text = searchTextOf(query.q === undefined ? [] : [query.q]);
  const list: ListSelection = {
    eventId,
    role: query.role,
    query: text === '' ? undefined : text,
    exclude: query.exclude,
  };
  const position =
    query.cursor === undefined
      ? undefined
      : decodeCursor(
          deps.cursorKey,
          query.cursor,
          { release: release.number, scope: participantsScope(list) },
          positionSchema,
        );
  await resolvedOf(deps, release, eventId);
  return {
    release: release.number,
    eventId,
    participants: await participantsPage(deps, release, list, position),
  };
}
