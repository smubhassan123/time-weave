import 'server-only';

import { AppError } from '@/server/http';
import type { EntityRecord } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { roleWording } from '@/shared/model';

import type { PublicDeps } from './deps';
import { getSharedMost } from './shared-most';
import { namesOf } from './views';

/** Most lives each list of the page offers; the rest are a click away on the life's own pages. */
export const COMPARE_LIST_SIZE = 8;

/** A life the reader can weave in: its names, what it did in the event, how many events it shared. */
export interface CompareChoice extends ReturnType<typeof namesOf> {
  readonly id: string;
  /** What it did in the event the reader was at (the first list only). */
  readonly role: string | null;
  /** How many events it shares with the first life in view (the second list only). */
  readonly shared: number | null;
}

export interface Compare {
  readonly release: number;
  /** The lives already in view, in lane order. */
  readonly inView: readonly CompareChoice[];
  /** The event the reader was at, when the link names one the release has. */
  readonly event: { readonly id: string; readonly title: string } | null;
  /** Others who took part in that event, and how many parts are not listed. */
  readonly fromEvent: { readonly choices: readonly CompareChoice[]; readonly more: number };
  /** The lives that shared the most events with the first life in view. */
  readonly sharedMost: { readonly name: string; readonly choices: readonly CompareChoice[] };
}

export interface CompareRequest {
  /** The lives in view, in lane order. */
  readonly entities: readonly string[];
  readonly eventId: string | undefined;
}

const choiceOf = (
  entity: EntityRecord,
  extra: { role?: string | null; shared?: number | null } = {},
): CompareChoice => ({ id: entity.id, ...namesOf(entity), role: null, shared: null, ...extra });

/**
 * "Compare with…" (M4): who took part in the event the reader was reading, and who shared the
 * most events with the first life in view, each without the lives already in view. It reads the
 * release's own participations and names, and nothing else: no date is read or invented.
 */
export async function getCompare(
  deps: PublicDeps,
  release: PublishedRelease,
  request: CompareRequest,
): Promise<Compare> {
  const { content } = deps.repos;
  const found = await content.entities(release, request.entities);
  const inView = request.entities.flatMap((id) => found.filter((entity) => entity.id === id));
  const [first] = inView;
  if (first === undefined || inView.length !== request.entities.length) {
    throw new AppError('not_found', 'A life of this weave is not in this release.');
  }
  const viewing = new Set(request.entities);

  const [eventRow] =
    request.eventId === undefined ? [] : await content.eventSummaries(release, [request.eventId]);
  const taking =
    eventRow === undefined
      ? null
      : await content.participants(release, eventRow.event_id, {
          limit: COMPARE_LIST_SIZE + viewing.size,
        });
  const others = [
    ...new Map(
      (taking?.items ?? [])
        .filter((item) => !viewing.has(item.entity_id))
        .map((item) => [item.entity_id, item] as const),
    ).values(),
  ].slice(0, COMPARE_LIST_SIZE);
  const roles = await content.roles(others.map((item) => item.role_key));

  const shared = await getSharedMost(deps, release, first.id);
  const top = shared.counts
    .filter((entry) => !viewing.has(entry.entityId))
    .slice(0, COMPARE_LIST_SIZE);
  const records = await content.entities(release, [
    ...others.map((item) => item.entity_id),
    ...top.map((entry) => entry.entityId),
  ]);
  const recordOf = (id: string) => records.find((entity) => entity.id === id);

  return {
    release: release.number,
    inView: inView.map((entity) => choiceOf(entity)),
    event: eventRow === undefined ? null : { id: eventRow.event_id, title: eventRow.title },
    fromEvent: {
      choices: others.flatMap((item) => {
        const entity = recordOf(item.entity_id);
        return entity === undefined
          ? []
          : [
              choiceOf(entity, {
                role: roleWording(item.role_label, roles.get(item.role_key), item.role_key),
              }),
            ];
      }),
      more: Math.max(0, (taking?.total ?? 0) - (taking?.items.length ?? 0)),
    },
    sharedMost: {
      name: first.version.display_name,
      choices: top.flatMap((entry) => {
        const entity = recordOf(entry.entityId);
        return entity === undefined ? [] : [choiceOf(entity, { shared: entry.shared })];
      }),
    },
  };
}
