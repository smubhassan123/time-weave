import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { checkOfPlan, planRelease } from '@/server/release';
import { createRepositories, pinKey, readLivePins } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import { lookupEntryOfVersion } from '@/server/rich-text-lookup';
import type { SessionClient } from '@/server/supabase/session-client';
import { unchangedSincePin, workspaceDepsOf } from '@/server/workspace';
import { passageLabel } from '@/shared/authoring';
import { createMentionIndex } from '@/shared/editor';
import { entityTypeSchema, overviewSchema, readinessSchema } from '@/shared/model';
import type { ChangeItem, Overview } from '@/shared/model';

import { attentionList } from './attention';
import { changedSince, describePathChange, draftCounts, draftItems } from './changes';
import type { WorkspaceItem } from './changes';
import { readEntities } from './entities';
import { readEvents } from './events';
import { passageVersionOfRow } from './passage-catalog';
import { releasesFrom } from './releases';

/**
 * The entities, events (not lifespans, which follow their entity), reading paths, featured
 * comparisons, and passages as they stand.
 */
export async function workspaceItems(
  repos: Repositories,
  entities: Awaited<ReturnType<typeof readEntities>>,
): Promise<WorkspaceItem[]> {
  const [events, paths, comparisons, passages, collections] = await Promise.all([
    readEvents(repos),
    repos.readingPaths.list(),
    repos.featuredComparisons.list(),
    repos.passages.list(),
    repos.passages.listCollections(),
  ]);
  const [pathVersions, comparisonVersions, passageVersions] = await Promise.all([
    inChunks(
      paths.map((row) => row.id),
      (ids) => repos.readingPaths.getCurrentMany(ids),
    ),
    inChunks(
      comparisons.map((row) => row.id),
      (ids) => repos.featuredComparisons.getCurrentMany(ids),
    ),
    inChunks(
      passages.map((row) => row.id),
      (ids) => repos.passages.getCurrentMany(ids),
    ),
  ]);
  const pathRows = new Map(paths.map((row) => [row.id, row]));
  const comparisonRows = new Map(comparisons.map((row) => [row.id, row]));
  const passageRows = new Map(passages.map((row) => [row.id, row]));
  const names = collections.map((collection) => ({
    key: collection.key,
    nameEn: collection.name_en,
  }));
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
    ...comparisonVersions.flatMap((version): WorkspaceItem[] => {
      const row = comparisonRows.get(version.featured_comparison_id);
      return row === undefined
        ? []
        : [
            {
              kind: 'featured_comparison',
              type: 'featured_comparison',
              id: row.id,
              title: version.title,
              readiness: readinessSchema.parse(row.readiness),
              revision: version.revision,
            },
          ];
    }),
    ...passageVersions.flatMap((version): WorkspaceItem[] => {
      const row = passageRows.get(version.passage_id);
      return row === undefined
        ? []
        : [
            {
              kind: 'passage',
              type: 'passage',
              id: row.id,
              title: passageLabel(passageVersionOfRow(version).reference, names),
              readiness: readinessSchema.parse(row.readiness),
              revision: version.revision,
            },
          ];
    }),
  ];
}

/**
 * Says what changed in each reading path the live release holds at an older revision, from the
 * steps of the two revisions (FU-97). The other kinds say only that they changed.
 */
async function withPathDetails(
  repos: Repositories,
  items: readonly ChangeItem[],
  now: ReadonlyMap<string, number>,
  pinned: ReadonlyMap<string, number>,
): Promise<ChangeItem[]> {
  return Promise.all(
    items.map(async (item) => {
      const key = `${item.type}:${item.id}`;
      const [held, current] = [pinned.get(key), now.get(key)];
      if (item.type !== 'reading_path' || item.what !== 'changed') {
        return item;
      }
      if (held === undefined || current === undefined) {
        return item;
      }
      const [before, after] = await Promise.all([
        repos.readingPaths.listItems(item.id, held),
        repos.readingPaths.listItems(item.id, current),
      ]);
      return { ...item, detail: describePathChange(before, after) };
    }),
  );
}

/**
 * What the workspace screen shows (W13): the check, the attention list, what changed since the
 * live release, and the release history. The check is the plan a publish would run, made once,
 * so the screen and a publish never disagree.
 */
export async function loadOverviewFrom(repos: Repositories): Promise<Overview> {
  // The plan reads every record in any state, but not the way this screen lists them (without
  // the archived ones, and with every passage), so the screen reads its own. The reads do not
  // depend on each other, so they go out together.
  const readItems = async () => {
    const entities = await readEntities(repos);
    return { entities, items: await workspaceItems(repos, entities) };
  };
  const [plan, { entities, items }, releases, live] = await Promise.all([
    planRelease(repos),
    readItems(),
    releasesFrom(repos),
    readLivePins(repos),
  ]);
  const check = checkOfPlan(plan);
  const pinned = live?.revisions ?? new Map<string, number>();
  // A newer revision that holds what the release holds (after a discard) is no change.
  const same = await unchangedSincePin(workspaceDepsOf(repos), items, pinned);
  const { ready, ...found } = changedSince(
    items.map((item) => {
      const held = pinned.get(pinKey(item.type, item.id));
      return held !== undefined && same.has(pinKey(item.type, item.id))
        ? { ...item, revision: held }
        : item;
    }),
    pinned,
  );
  const changes = {
    ...found,
    items: await withPathDetails(
      repos,
      found.items,
      new Map(items.map((item) => [`${item.type}:${item.id}`, item.revision])),
      pinned,
    ),
  };

  return overviewSchema.parse({
    check,
    ready,
    drafts: draftItems(items).length,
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
    changes: { since: live?.number ?? null, ...changes, draftCounts: draftCounts(items) },
    releases: releases.releases,
  });
}

export function loadAuthorOverview(db: SessionClient): Promise<Overview> {
  return loadOverviewFrom(createRepositories(db));
}
