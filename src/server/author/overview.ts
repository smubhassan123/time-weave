import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { checkOfPlan, planRelease } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import { lookupEntryOfVersion } from '@/server/rich-text-lookup';
import type { SessionClient } from '@/server/supabase/session-client';
import { createMentionIndex } from '@/shared/editor';
import { entityTypeSchema, overviewSchema, readinessSchema } from '@/shared/model';
import type { Overview } from '@/shared/model';

import { attentionList } from './attention';
import { changedSince } from './changes';
import type { WorkspaceItem } from './changes';
import { readEntities } from './entities';
import { readEvents } from './events';
import { releasesFrom } from './releases';

/** The entities, events (not lifespans, which follow their entity), and reading paths as they stand. */
async function workspaceItems(
  repos: Repositories,
  entities: Awaited<ReturnType<typeof readEntities>>,
): Promise<WorkspaceItem[]> {
  const [events, paths] = await Promise.all([readEvents(repos), repos.readingPaths.list()]);
  const pathVersions = await inChunks(
    paths.map((row) => row.id),
    (ids) => repos.readingPaths.getCurrentMany(ids),
  );
  const pathRows = new Map(paths.map((row) => [row.id, row]));
  return [
    ...entities.map(({ row, version }): WorkspaceItem => ({
      kind: entityTypeSchema.parse(row.entity_type),
      type: 'entity',
      id: row.id,
      title: version.display_name,
      readiness: readinessSchema.parse(row.readiness),
      revision: version.revision,
    })),
    ...events
      .filter(({ row }) => row.owner_entity_id === null)
      .map(({ row, version }): WorkspaceItem => ({
        kind: 'event',
        type: 'event',
        id: row.id,
        title: version.title,
        readiness: readinessSchema.parse(row.readiness),
        revision: version.revision,
      })),
    ...pathVersions.flatMap((version): WorkspaceItem[] => {
      const row = pathRows.get(version.path_id);
      return row === undefined
        ? []
        : [
            {
              kind: 'reading_path',
              type: 'reading_path',
              id: row.id,
              title: version.title,
              readiness: readinessSchema.parse(row.readiness),
              revision: version.revision,
            },
          ];
    }),
  ];
}

/** The revision each entity, event, and reading path is pinned at in the live release, by `type:id`. */
async function pinnedRevisions(
  repos: Repositories,
  releaseId: string,
): Promise<Map<string, number>> {
  const pinned = new Map<string, number>();
  for (const item of await repos.releases.listItems(releaseId)) {
    if (
      item.item_type === 'entity' ||
      item.item_type === 'event' ||
      item.item_type === 'reading_path'
    ) {
      pinned.set(`${item.item_type}:${item.item_id}`, item.revision);
    }
  }
  return pinned;
}

/**
 * What the workspace screen shows (W13): the check, the attention list, what changed since the
 * live release, and the release history. The check is the plan a publish would run, made once,
 * so the screen and a publish never disagree.
 */
export async function loadOverviewFrom(repos: Repositories): Promise<Overview> {
  const plan = await planRelease(repos);
  const entities = await readEntities(repos);
  const [items, releases, site] = await Promise.all([
    workspaceItems(repos, entities),
    releasesFrom(repos),
    repos.siteState.get(),
  ]);
  const check = checkOfPlan(plan);
  const live = releases.releases.find((release) => release.id === site.current_release_id);
  const changes =
    live === undefined
      ? changedSince(items, new Map())
      : changedSince(items, await pinnedRevisions(repos, live.id));

  return overviewSchema.parse({
    check,
    ready: items.filter((item) => item.readiness === 'ready').length,
    drafts: items.filter((item) => item.readiness === 'draft').length,
    attention: attentionList({
      check,
      manifest: plan.manifest,
      lifespanOwners: new Map(entities.map(({ row }) => [row.lifespan_event_id, row.id])),
      people: createMentionIndex(
        entities.map(({ row, version }) => ({
          id: row.id,
          forms: lookupEntryOfVersion(version).aliases,
        })),
      ),
    }),
    changes: { since: live?.number ?? null, ...changes },
    releases: releases.releases,
  });
}

export function loadAuthorOverview(db: SessionClient): Promise<Overview> {
  return loadOverviewFrom(createRepositories(db));
}
