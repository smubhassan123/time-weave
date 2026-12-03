import 'server-only';

import { z } from 'zod';

import { AppError } from '@/server/http';
import type { ParticipantPosition, ReleasedParticipation } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { derivationSchema, displayClassSchema, eventKindSchema, idSchema } from '@/shared/model';
import type { EventResponse, ParticipantsResponse } from '@/shared/model';

import { decodeCursor, encodeCursor } from './cursor';
import type { PublicDeps } from './deps';
import { renderStored } from './rich-text';
import { sourceOf, summariesOfParticipations, timingOf } from './views';

/** Participants per page (plan 9.7): an event with hundreds of them is never loaded whole. */
export const PARTICIPANT_PAGE_SIZE = 50;

const positionSchema = z.strictObject({
  editorialOrder: z.int(),
  entityId: idSchema,
  participationId: idSchema,
  /** The perspective entity, whose participations the first page showed apart. */
  exclude: idSchema.nullable(),
});

const scopeOf = (eventId: string): string => `participants:${eventId}`;

/** A page of participants (summaries only) and the cursor for the next one, if any. */
async function participantsPage(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  options: { exclude: string | null; after: ParticipantPosition | undefined },
) {
  const found = await deps.repos.content.participants(release, eventId, {
    limit: PARTICIPANT_PAGE_SIZE + 1,
    ...(options.exclude === null ? {} : { exclude: options.exclude }),
    ...(options.after === undefined ? {} : { after: options.after }),
  });
  const page: ReleasedParticipation[] = found.items.slice(0, PARTICIPANT_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    items: await summariesOfParticipations(deps, page),
    total: found.total,
    nextCursor:
      found.items.length > PARTICIPANT_PAGE_SIZE && last !== undefined
        ? encodeCursor(deps.cursorKey, {
            release: release.number,
            scope: scopeOf(eventId),
            position: {
              editorialOrder: last.editorial_order,
              entityId: last.entity_id,
              participationId: last.participation_id,
              exclude: options.exclude,
            },
          })
        : null,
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
  const detail = await content.eventDetail(release, eventId);
  if (detail === null) {
    throw new AppError('not_found', 'That event is not in this release.');
  }
  const resolved = await resolvedOf(deps, release, eventId);
  const own =
    perspectiveId === undefined
      ? []
      : await content.participations(release, [perspectiveId], eventId);
  const exclude = own.length === 0 ? null : (perspectiveId ?? null);

  const [explanations, narratives, place, sources, participants] = await Promise.all([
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
    participantsPage(deps, release, eventId, { exclude, after: undefined }),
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
    exclude ?? undefined,
  );
  const marks = await summariesOfParticipations(deps, own);

  const [placeRecord] = place;
  return {
    release: release.number,
    perspective:
      exclude === null
        ? null
        : {
            entityId: exclude,
            participations: marks.map((mark, index) => ({
              ...mark,
              narrativeHtml: narrativeHtml[index] ?? null,
              sources: (
                sources.get(`participation:${own[index]?.participation_id ?? ''}`) ?? []
              ).map(sourceOf),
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
      sources: (sources.get(`event:${eventId}`) ?? []).map(sourceOf),
    },
    participants,
  };
}

/**
 * `GET /r/{release}/events/{id}/participants?cursor=`: the first page, or the page a cursor
 * names. The cursor is bound to this release and event (and carries the perspective that was
 * shown apart), so it cannot be replayed anywhere else.
 */
export async function getParticipants(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  cursor: string | undefined,
): Promise<ParticipantsResponse> {
  const position =
    cursor === undefined
      ? undefined
      : decodeCursor(
          deps.cursorKey,
          cursor,
          { release: release.number, scope: scopeOf(eventId) },
          positionSchema,
        );
  await resolvedOf(deps, release, eventId);
  return {
    release: release.number,
    eventId,
    participants: await participantsPage(deps, release, eventId, {
      exclude: position?.exclude ?? null,
      after: position,
    }),
  };
}
