import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { compareText, normalizeSearchText } from '@/shared/helpers';
import type { SourceOption } from '@/shared/model';

export interface SourceOptionRepos {
  readonly sources: Pick<Repositories['sources'], 'list' | 'getCurrentMany'>;
}

/** Every source that is not archived, by title: what a citation can point at. */
export async function listSourceOptionsFrom(repos: SourceOptionRepos): Promise<SourceOption[]> {
  const rows = await repos.sources.list();
  const versions = await inChunks(
    rows.map((row) => row.id),
    (ids) => repos.sources.getCurrentMany(ids),
  );
  return versions
    .map((version) => ({ id: version.source_id, title: version.title }))
    .sort(
      (a, b) =>
        compareText(normalizeSearchText(a.title), normalizeSearchText(b.title)) ||
        compareText(a.id, b.id),
    );
}

export function listAuthorSourceOptions(db: SessionClient): Promise<SourceOption[]> {
  return listSourceOptionsFrom(createRepositories(db));
}
