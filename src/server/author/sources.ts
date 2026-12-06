import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { createRepositories } from '@/server/repo';
import type { Repositories, TableRow } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import {
  sourceEditorPageSchema,
  sourceKindSchema,
  sourceListSchema,
  sourceVersionSchema,
} from '@/shared/model';
import type { SourceEditorPage, SourceList, SourceVersion } from '@/shared/model';

import { summaryOf } from './assets';

/** The repository methods the Sources pages read. A test can supply a smaller set. */
export interface SourcePageRepos {
  readonly sources: Pick<Repositories['sources'], 'list' | 'get' | 'getCurrent' | 'getCurrentMany'>;
  readonly assets: Pick<Repositories['assets'], 'listByStatus'>;
}

/** The model's source version of a stored row. Rows are parsed, never trusted (AGENTS.md section 3). */
export function sourceVersionOfRow(row: TableRow<'source_versions'>): SourceVersion {
  return sourceVersionSchema.parse({
    kind: row.kind,
    title: row.title,
    author: row.author,
    locator: row.locator,
    assetId: row.asset_id,
    url: row.url,
    note: row.note,
  });
}

/** The sources that are not archived, by title, for the list page. */
export async function listSourcesFrom(repos: SourcePageRepos): Promise<SourceList> {
  const rows = await repos.sources.list();
  const versions = await inChunks(
    rows.map((row) => row.id),
    (ids) => repos.sources.getCurrentMany(ids),
  );
  return sourceListSchema.parse(
    versions
      .map((version) => ({
        id: version.source_id,
        kind: sourceKindSchema.parse(version.kind),
        title: version.title,
        author: version.author,
      }))
      .sort(
        (a, b) =>
          compareText(normalizeSearchText(a.title), normalizeSearchText(b.title)) ||
          compareText(a.id, b.id),
      ),
  );
}

export function listAuthorSources(db: SessionClient): Promise<SourceList> {
  return listSourcesFrom(createRepositories(db));
}

/**
 * What the source editor starts from: the source (or none, for a new one) and the PDFs it can
 * point at. `null` when there is no such source or it is archived, so it is no longer edited.
 */
export async function loadSourceEditor(
  repos: SourcePageRepos,
  id: string | null,
): Promise<SourceEditorPage | null> {
  const files = (await repos.assets.listByStatus('verified'))
    .filter((asset) => asset.media_type === 'application/pdf')
    .map(summaryOf);
  if (id === null) {
    return sourceEditorPageSchema.parse({ data: null, files });
  }
  const [row, version] = await Promise.all([repos.sources.get(id), repos.sources.getCurrent(id)]);
  if (row?.archived_at !== null || version === null) {
    return null;
  }
  return sourceEditorPageSchema.parse({
    data: { id, version: sourceVersionOfRow(version), revision: version.revision },
    files,
  });
}

export function loadAuthorSourceEditor(
  db: SessionClient,
  id: string | null,
): Promise<SourceEditorPage | null> {
  return loadSourceEditor(createRepositories(db), id);
}
