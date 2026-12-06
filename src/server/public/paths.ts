import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { endpointSchema } from '@/shared/model';
import type { PathResponse } from '@/shared/model';

import type { PublicDeps } from './deps';
import { renderStored } from './rich-text';
import { listedSources } from './sources';
import { loadTimings, summaryOf } from './views';

/**
 * `GET /r/{release}/paths/{id}` (plan 9.5): the author's reading path, its steps in the author's
 * order with the note on each (rendered like any public rich text) and the resolved timing of
 * each step's event. The order is editorial and asserts no timing.
 */
export async function getPath(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<PathResponse> {
  const { content, timing } = deps.repos;
  const path = await content.releasedPath(release, id);
  if (path === null) {
    throw new AppError('not_found', 'That reading path is not in this release.');
  }
  const eventIds = [...new Set(path.items.map((item) => item.event_id))];
  const [rows, resolved] = await Promise.all([
    content.eventSummaries(release, eventIds),
    timing.resolved(release, eventIds),
  ]);
  const [timings, notes, noteSources] = await Promise.all([
    loadTimings(deps, release, resolved),
    renderStored(
      deps,
      release,
      path.items.map((item) => ({
        field: 'pathNote' as const,
        doc: item.narrative,
        schemaVersion: item.narrative_schema_version,
        refs: item.narrative_refs,
      })),
      path.perspective_entity_id ?? undefined,
    ),
    Promise.all(path.items.map((item) => listedSources(deps, release, [], [item.narrative_refs]))),
  ]);
  return {
    release: release.number,
    id,
    title: path.title,
    summary: path.summary,
    perspectiveEntityId: path.perspective_entity_id,
    items: path.items.map((item, index) => {
      const row = rows.find((candidate) => candidate.event_id === item.event_id);
      const eventTiming = timings.get(item.event_id);
      if (row === undefined || eventTiming === undefined) {
        throw new RangeError(
          `Step ${item.item_id} of ${id} names an event that release ${String(release.number)} does not resolve`,
        );
      }
      return {
        itemId: item.item_id,
        eventId: item.event_id,
        endpoint: endpointSchema.nullable().parse(item.endpoint),
        perspectiveEntityId: item.perspective_entity_id,
        narrativeHtml: notes[index] ?? null,
        noteSources: noteSources[index] ?? [],
        event: summaryOf(row, eventTiming),
      };
    }),
  };
}
