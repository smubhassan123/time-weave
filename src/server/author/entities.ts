import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { latestBy } from '@/server/helpers/latest-by';
import { timingRuleOfVersion } from '@/server/release';
import { RepoError, citationsOf, createRepositories } from '@/server/repo';
import type { Repositories, TableRow } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { entityNamesV1Schema } from '@/shared/conventions';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import {
  entityEditorDataSchema,
  entityListItemSchema,
  entityNamesSchema,
  entityTypeSchema,
  entityVersionSchema,
  readinessSchema,
} from '@/shared/model';
import type {
  EntityEditorData,
  EntityListItem,
  EntityVersion,
  ReleasePin,
  SimilarEntityCandidate,
} from '@/shared/model';

import { imageIdsOf, loadAssetFiles } from './asset-files';
import type { AssetFileRepos } from './asset-files';
import { loadAboutDraft } from './body-draft';
import type { BodyDraftRepos } from './body-draft';
import { readEditorPin } from './release-pin';

/** The repository methods the entity pages read. A test can supply a smaller set. */
export interface EntityPageRepos extends BodyDraftRepos, AssetFileRepos {
  readonly entities: Pick<Repositories['entities'], 'list' | 'getCurrentMany'>;
  readonly timingRules: Pick<Repositories['timingRules'], 'list' | 'listVersionsReferencingEvent'>;
  readonly sources: Pick<Repositories['sources'], 'listLinksForTarget'>;
}

type EntityRow = TableRow<'entities'>;
type EntityVersionRow = TableRow<'entity_versions'>;

/** The model's version of a stored one. Rows are parsed, never trusted (AGENTS.md section 3). */
export function entityVersionOfRow(row: EntityVersionRow): EntityVersion {
  const about =
    row.about === null ? null : { schemaVersion: row.about_schema_version, doc: row.about };
  return entityVersionSchema.parse({
    entityId: row.entity_id,
    displayName: row.display_name,
    names: entityNamesV1Schema.parse(row.names),
    aliases: row.aliases,
    summary: row.summary,
    about,
    isOngoing: row.is_ongoing,
    honorificKey: row.honorific_key,
    avatarKey: row.avatar_key,
    imageryPolicy: row.imagery_policy,
  });
}

export interface EntityEntry {
  readonly row: EntityRow;
  readonly version: EntityVersionRow;
}
type Entry = EntityEntry;

/**
 * Every entity that is not archived (or, with `archived`, every one that is), with its current
 * version, by display name.
 */
export async function readEntities(
  repos: EntityPageRepos,
  options: { readonly archived?: boolean } = {},
): Promise<Entry[]> {
  const rows =
    options.archived === true
      ? (await repos.entities.list({ includeArchived: true })).filter(
          (row) => row.archived_at !== null,
        )
      : await repos.entities.list();
  const versions = new Map(
    (
      await inChunks(
        rows.map((row) => row.id),
        (ids) => repos.entities.getCurrentMany(ids),
      )
    ).map((version) => [version.entity_id, version]),
  );
  const entries = rows.map((row) => {
    const version = versions.get(row.id);
    if (version === undefined) {
      throw new RepoError(
        'not_found',
        { table: 'entity_versions', operation: 'getCurrentMany' },
        `${row.id} has no version`,
      );
    }
    return { row, version };
  });
  return entries.sort(
    (a, b) =>
      compareText(
        normalizeSearchText(a.version.display_name),
        normalizeSearchText(b.version.display_name),
      ) || compareText(a.row.id, b.row.id),
  );
}

function listItem({ row, version }: Entry): EntityListItem {
  return entityListItemSchema.parse({
    id: row.id,
    entityType: row.entity_type,
    readiness: row.readiness,
    displayName: version.display_name,
  });
}

export function candidateOf(entry: Entry): SimilarEntityCandidate {
  return {
    ...listItem(entry),
    aliases: entry.version.aliases,
    names: entityNamesSchema.parse(entry.version.names),
    summary: entry.version.summary,
    honorificKey: entry.version.honorific_key,
    imageryPolicy: entry.version.imagery_policy,
  };
}

/** The entities of the workspace that are not archived, for the list page. */
export async function listEntitiesFrom(repos: EntityPageRepos): Promise<EntityListItem[]> {
  return (await readEntities(repos)).map(listItem);
}

export function listAuthorEntities(db: SessionClient): Promise<EntityListItem[]> {
  return listEntitiesFrom(createRepositories(db));
}

/** The archived entities, for the list page's "Archived" section, where they can be deleted. */
export async function listArchivedEntitiesFrom(repos: EntityPageRepos): Promise<EntityListItem[]> {
  return (await readEntities(repos, { archived: true })).map(listItem);
}

export function listAuthorArchivedEntities(db: SessionClient): Promise<EntityListItem[]> {
  return listArchivedEntitiesFrom(createRepositories(db));
}

/** Every entity's names, for the duplicate warning of a new entity. */
export async function listAuthorEntityCandidates(
  db: SessionClient,
): Promise<SimilarEntityCandidate[]> {
  return (await readEntities(createRepositories(db))).map(candidateOf);
}

/**
 * What the editor starts from, or `null` when there is no such entity (or it is archived, so it
 * is no longer edited). The rules are the active ones that have the lifespan event as their
 * first event, with the sources their current revision cites; the editor shows the ones it
 * knows and leaves the rest alone.
 */
export async function loadEntityEditor(
  repos: EntityPageRepos,
  id: string,
  pin: ReleasePin | null = null,
): Promise<EntityEditorData | null> {
  const entries = await readEntities(repos);
  const own = entries.find(({ row }) => row.id === id);
  if (own === undefined) {
    return null;
  }
  const { row, version } = own;

  const active = new Set((await repos.timingRules.list()).map((rule) => rule.id));
  const current = latestBy(
    await repos.timingRules.listVersionsReferencingEvent(row.lifespan_event_id),
    (rule) => rule.rule_id,
  ).filter((rule) => active.has(rule.rule_id) && rule.event_a_id === row.lifespan_event_id);
  const rules = [];
  for (const stored of current) {
    const rule = timingRuleOfVersion(stored);
    if (typeof rule === 'string') {
      throw new RepoError(
        'invalid_data',
        { table: 'timing_rule_versions', operation: 'loadEntityEditor' },
        `rule ${stored.rule_id} cannot be read: ${rule}`,
      );
    }
    const links = await repos.sources.listLinksForTarget(
      'timing_rule',
      stored.rule_id,
      stored.revision,
    );
    rules.push({ ruleId: stored.rule_id, rule, citations: citationsOf(links) });
  }

  const links = await repos.sources.listLinksForTarget('entity', id, version.revision);
  const aboutDraft = await loadAboutDraft(repos, id, version.revision);
  const entityVersion = entityVersionOfRow(version);
  return entityEditorDataSchema.parse({
    id,
    entityType: entityTypeSchema.parse(row.entity_type),
    readiness: readinessSchema.parse(row.readiness),
    pin,
    lifespanEventId: row.lifespan_event_id,
    version: entityVersion,
    revision: version.revision,
    aboutDraft,
    citations: citationsOf(links),
    rules,
    others: entries.filter((entry) => entry.row.id !== id).map(candidateOf),
    assetFiles: await loadAssetFiles(repos, [
      ...imageIdsOf(entityVersion.about?.doc),
      ...imageIdsOf(aboutDraft?.doc),
    ]),
  });
}

export async function loadAuthorEntityEditor(
  db: SessionClient,
  id: string,
): Promise<EntityEditorData | null> {
  const repos = createRepositories(db);
  return loadEntityEditor(repos, id, await readEditorPin(repos, 'entity', id));
}
