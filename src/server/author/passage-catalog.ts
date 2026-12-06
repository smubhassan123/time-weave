import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { createRepositories, RepoError } from '@/server/repo';
import type { Repositories, TableRow } from '@/server/repo';
import { passageReferenceOf } from '@/server/repo/passages';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText } from '@/shared/helpers';
import {
  comparePassageReferences,
  passageCatalogSchema,
  passageLinkSchema,
  passageVersionSchema,
  readinessSchema,
} from '@/shared/model';
import type { PassageCatalog, PassageVersion } from '@/shared/model';

/** The repository methods the passage catalog reads. A test can supply a smaller set. */
export interface PassageCatalogRepos {
  readonly passages: Pick<
    Repositories['passages'],
    'list' | 'getCurrentMany' | 'listAllLinks' | 'listCollections'
  >;
}

/** The model's version of a stored one. Rows are parsed, never trusted (AGENTS.md section 3). */
export function passageVersionOfRow(row: TableRow<'passage_versions'>): PassageVersion {
  const reference = passageReferenceOf(row);
  if (typeof reference === 'string') {
    throw new RepoError(
      'invalid_data',
      { table: 'passage_versions', operation: 'passageVersionOfRow' },
      `passage ${row.passage_id} cannot be read: ${reference}`,
    );
  }
  return passageVersionSchema.parse({
    reference,
    arabic: row.arabic,
    transliteration: row.transliteration,
    translation: row.translation,
    sourceId: row.source_id,
    note: row.note === null ? null : { schemaVersion: row.note_schema_version, doc: row.note },
    eraKey: row.era_key,
  });
}

export const linkOfRow = (row: TableRow<'passage_links'>) =>
  passageLinkSchema.parse({
    eventId: row.event_id,
    relation: row.relation,
    ...(row.note === null ? {} : { note: row.note }),
  });

/**
 * Every passage that is not archived, in reference order, with the events its current revision
 * links, and every hadith collection. The one read the list, the "already here" check, and the
 * event editor's picker share.
 */
export async function listPassageCatalogFrom(repos: PassageCatalogRepos): Promise<PassageCatalog> {
  const [rows, collections, allLinks] = await Promise.all([
    repos.passages.list(),
    repos.passages.listCollections(),
    repos.passages.listAllLinks(),
  ]);
  const versions = await inChunks(
    rows.map((row) => row.id),
    (ids) => repos.passages.getCurrentMany(ids),
  );
  const readiness = new Map(rows.map((row) => [row.id, row.readiness]));
  // The links of each revision, found by passage and revision (a list is not searched for each passage).
  const linksOf = new Map<string, TableRow<'passage_links'>[]>();
  for (const link of allLinks) {
    const key = `${link.passage_id}:${String(link.passage_revision)}`;
    linksOf.set(key, [...(linksOf.get(key) ?? []), link]);
  }
  return passageCatalogSchema.parse({
    passages: versions
      .map((version) => {
        const { reference, arabic, translation, eraKey } = passageVersionOfRow(version);
        return {
          id: version.passage_id,
          reference,
          arabic,
          translation,
          eraKey,
          readiness: readinessSchema.parse(readiness.get(version.passage_id)),
          links: (linksOf.get(`${version.passage_id}:${String(version.revision)}`) ?? []).map(
            linkOfRow,
          ),
        };
      })
      .sort(
        (a, b) => comparePassageReferences(a.reference, b.reference) || compareText(a.id, b.id),
      ),
    collections: collections.map((collection) => ({
      key: collection.key,
      nameEn: collection.name_en,
      nameAr: collection.name_ar,
    })),
  });
}

export function listAuthorPassages(db: SessionClient): Promise<PassageCatalog> {
  return listPassageCatalogFrom(createRepositories(db));
}
