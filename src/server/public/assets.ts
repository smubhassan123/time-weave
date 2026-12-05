import 'server-only';

import { AppError } from '@/server/http';
import type { PublicRepos } from '@/server/repo/public-reads';
import type { PublishedRelease } from '@/server/repo/public-release';

/**
 * The file of an asset a published release holds (plan 13.1): attached to a pinned event
 * revision, or in the rich text of a pinned event or entity. Any other asset is a 404, even a
 * verified one that a later release holds, so a release-pinned address never leaks a file.
 */
export async function getReleasedFile(
  repos: Pick<PublicRepos, 'assets' | 'files'>,
  release: PublishedRelease,
  assetId: string,
): Promise<{ readonly bytes: Uint8Array; readonly mediaType: string }> {
  const asset = await repos.assets.released(release.id, assetId);
  const bytes = asset === null ? null : await repos.files.download(asset.storage_key);
  if (asset === null || bytes === null) {
    throw new AppError('not_found', 'Not found.');
  }
  return { bytes, mediaType: asset.media_type };
}
