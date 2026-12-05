import 'server-only';

import type { Repositories } from '@/server/repo';
import type { Doc } from '@/shared/editor';
import { compareText } from '@/shared/helpers';
import type { AssetSummary } from '@/shared/model';

import { summaryOf } from './assets';

/** What reading the files of a record's editor needs from the repositories. */
export interface AssetFileRepos {
  readonly assets: Pick<Repositories['assets'], 'getMany'>;
}

/** The files a text holds as image blocks. */
export function imageIdsOf(doc: Doc | null | undefined): string[] {
  return (doc?.content ?? []).flatMap((block) =>
    block.type === 'image' ? [block.attrs.assetId] : [],
  );
}

/**
 * What the editor shows of each file it is given (a thumbnail needs the type, a drawing is
 * editable, a pending upload shows as one). A file that no longer exists is left out: the
 * editor shows its block without a picture and the check says why it cannot publish.
 */
export async function loadAssetFiles(
  repos: AssetFileRepos,
  ids: readonly string[],
): Promise<AssetSummary[]> {
  const rows = await repos.assets.getMany([...new Set(ids)]);
  return rows.map(summaryOf).sort((a, b) => compareText(a.id, b.id));
}
