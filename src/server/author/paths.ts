import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { createRepositories } from '@/server/repo';
import type { Repositories, TableRow } from '@/server/repo';
import type { FeaturedComparisonVersion as ComparisonVersionRow } from '@/server/repo/featured-comparisons';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import {
  comparisonEditorPageSchema,
  featuredComparisonVersionSchema,
  pathEditorPageSchema,
  pathListSchema,
  readingPathItemSchema,
  readingPathVersionSchema,
  readinessSchema,
  roleWording,
} from '@/shared/model';
import type {
  ComparisonEditorPage,
  FeaturedComparisonVersion,
  PathEditorOptions,
  PathEditorPage,
  PathList,
  PathPart,
  ReadingPathItem,
  ReadingPathVersion,
  ReleasePin,
} from '@/shared/model';

import { loadPathNoteDraft } from './body-draft';
import { candidateOf, listEntitiesFrom, readEntities } from './entities';
import { itemsOf, readEvents } from './events';
import type { EventPageRepos } from './events';
import { readEditorPin } from './release-pin';
import { listSourceOptionsFrom } from './source-options';

/** The longest account text a part carries to the path editor; a longer one is cut. */
const PART_TEXT_LENGTH = 300;

/** The repository methods the path and comparison pages read. A test can supply a smaller set. */
export interface PathPageRepos extends EventPageRepos {
  readonly readingPaths: Pick<
    Repositories['readingPaths'],
    'list' | 'get' | 'getCurrent' | 'getCurrentMany' | 'listItems'
  >;
  readonly featuredComparisons: Pick<
    Repositories['featuredComparisons'],
    'list' | 'get' | 'getCurrent' | 'getCurrentMany'
  >;
}

export function readingPathVersionOfRow(
  row: TableRow<'reading_path_versions'>,
): ReadingPathVersion {
  return readingPathVersionSchema.parse({
    title: row.title,
    summary: row.summary,
    perspectiveEntityId: row.perspective_entity_id,
  });
}

/** The model's step of a stored item. Rows are parsed, never trusted (AGENTS.md section 3). */
export function readingPathItemOfRow(row: TableRow<'reading_path_items'>): ReadingPathItem {
  return readingPathItemSchema.parse({
    itemId: row.item_id,
    position: row.position,
    eventId: row.event_id,
    endpoint: row.endpoint,
    narrative:
      row.narrative === null
        ? null
        : { schemaVersion: row.narrative_schema_version, doc: row.narrative },
    perspectiveEntityId: row.perspective_entity_id,
  });
}

export function featuredComparisonVersionOfRow(
  row: ComparisonVersionRow,
): FeaturedComparisonVersion {
  return featuredComparisonVersionSchema.parse({
    title: row.title,
    summary: row.summary,
    entityIds: row.entity_ids,
    mode: row.mode,
    viewWindow: row.view_window,
    displayCalendars: row.display_calendars,
  });
}

const byTitle = <T extends { readonly title: string; readonly id: string }>(a: T, b: T): number =>
  compareText(normalizeSearchText(a.title), normalizeSearchText(b.title)) ||
  compareText(a.id, b.id);

/** The reading paths and featured comparisons that are not archived, for the list page. */
export async function listPathsFrom(repos: PathPageRepos): Promise<PathList> {
  const [pathRows, comparisonRows] = await Promise.all([
    repos.readingPaths.list(),
    repos.featuredComparisons.list(),
  ]);
  const [pathVersions, comparisonVersions] = await Promise.all([
    inChunks(
      pathRows.map((row) => row.id),
      (ids) => repos.readingPaths.getCurrentMany(ids),
    ),
    inChunks(
      comparisonRows.map((row) => row.id),
      (ids) => repos.featuredComparisons.getCurrentMany(ids),
    ),
  ]);
  const pathVersionOf = new Map(pathVersions.map((version) => [version.path_id, version]));
  const comparisonVersionOf = new Map(
    comparisonVersions.map((version) => [version.featured_comparison_id, version]),
  );
  const paths = await Promise.all(
    pathRows.flatMap((row) => {
      const version = pathVersionOf.get(row.id);
      return version === undefined
        ? []
        : [
            repos.readingPaths.listItems(row.id, version.revision).then((items) => ({
              id: row.id,
              title: version.title,
              readiness: readinessSchema.parse(row.readiness),
              steps: items.length,
            })),
          ];
    }),
  );
  const comparisons = comparisonRows.flatMap((row) => {
    const version = comparisonVersionOf.get(row.id);
    return version === undefined
      ? []
      : [
          {
            id: row.id,
            title: version.title,
            readiness: readinessSchema.parse(row.readiness),
            lives: version.entity_ids.length,
          },
        ];
  });
  return pathListSchema.parse({
    paths: paths.sort(byTitle),
    comparisons: comparisons.sort(byTitle),
  });
}

export function listAuthorPaths(db: SessionClient): Promise<PathList> {
  return listPathsFrom(createRepositories(db));
}

function excerptOf(text: string | null): string | null {
  const plain = text?.trim() ?? '';
  if (plain === '') {
    return null;
  }
  return plain.length > PART_TEXT_LENGTH ? `${plain.slice(0, PART_TEXT_LENGTH).trimEnd()}…` : plain;
}

/** What each entity does in each event, as a role, a headline, and the start of the account. */
async function readParts(
  repos: PathPageRepos,
  rows: readonly TableRow<'participations'>[],
): Promise<PathPart[]> {
  const roles = await repos.roles.list({ includeArchived: true });
  const versions = await inChunks(
    rows.map((row) => row.id),
    (ids) => repos.participations.getCurrentMany(ids),
  );
  const byKey = new Map(roles.map((role) => [role.key, role]));
  return versions.map((version) => ({
    eventId: version.event_id,
    entityId: version.entity_id,
    roleLabel: roleWording(version.role_label, byKey.get(version.role_key), version.role_key),
    headline: version.headline,
    text: excerptOf(version.narrative_text),
  }));
}

async function readPathOptions(repos: PathPageRepos): Promise<PathEditorOptions> {
  const [events, entities, participations] = await Promise.all([
    readEvents(repos),
    readEntities(repos),
    repos.participations.list(),
  ]);
  return {
    entities: entities.map(candidateOf),
    events: itemsOf(events, entities, participations),
    sources: await listSourceOptionsFrom(repos),
    lifespans: entities.map(({ row }) => ({ entityId: row.id, eventId: row.lifespan_event_id })),
    parts: await readParts(repos, participations),
  };
}

/**
 * What the path editor starts from. With no `id` it is a new path: no data, and what the pickers
 * offer. Otherwise `null` when there is no such path or it is archived, so it is no longer edited.
 */
export async function loadPathEditor(
  repos: PathPageRepos,
  id: string | null,
  pin: ReleasePin | null = null,
): Promise<PathEditorPage | null> {
  const options = await readPathOptions(repos);
  if (id === null) {
    return pathEditorPageSchema.parse({ data: null, options });
  }
  const [row, version] = await Promise.all([
    repos.readingPaths.get(id),
    repos.readingPaths.getCurrent(id),
  ]);
  if (row?.archived_at !== null || version === null) {
    return null;
  }
  const items = await repos.readingPaths.listItems(id, version.revision);
  const steps = await Promise.all(
    items.map(async (item) => ({
      item: readingPathItemOfRow(item),
      noteDraft: await loadPathNoteDraft(repos, item.item_id, version.revision),
    })),
  );
  return pathEditorPageSchema.parse({
    data: {
      id,
      slug: row.slug,
      readiness: readinessSchema.parse(row.readiness),
      pin,
      version: readingPathVersionOfRow(version),
      revision: version.revision,
      steps: steps.sort((a, b) => a.item.position - b.item.position),
    },
    options,
  });
}

export async function loadAuthorPathEditor(
  db: SessionClient,
  id: string | null,
): Promise<PathEditorPage | null> {
  const repos = createRepositories(db);
  return loadPathEditor(repos, id, await readEditorPin(repos, 'reading_path', id));
}

/** What the comparison editor starts from: the comparison (or none, for a new one) and the lives. */
export async function loadComparisonEditor(
  repos: PathPageRepos,
  id: string | null,
  pin: ReleasePin | null = null,
): Promise<ComparisonEditorPage | null> {
  const entities = await listEntitiesFrom(repos);
  if (id === null) {
    return comparisonEditorPageSchema.parse({ data: null, entities });
  }
  const [row, version] = await Promise.all([
    repos.featuredComparisons.get(id),
    repos.featuredComparisons.getCurrent(id),
  ]);
  if (row?.archived_at !== null || version === null) {
    return null;
  }
  return comparisonEditorPageSchema.parse({
    data: {
      id,
      slug: row.slug,
      readiness: readinessSchema.parse(row.readiness),
      pin,
      version: featuredComparisonVersionOfRow(version),
      revision: version.revision,
    },
    entities,
  });
}

export async function loadAuthorComparisonEditor(
  db: SessionClient,
  id: string | null,
): Promise<ComparisonEditorPage | null> {
  const repos = createRepositories(db);
  return loadComparisonEditor(repos, id, await readEditorPin(repos, 'featured_comparison', id));
}
