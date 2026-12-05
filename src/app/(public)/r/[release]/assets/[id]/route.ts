import { z } from 'zod';

import { fileResponse, publicRoute } from '@/server/http';
import { getReleasedFile } from '@/server/public/assets';
import { pinnedRelease } from '@/server/public/deps';
import { idSchema, releaseParamSchema } from '@/shared/model';

/**
 * `GET /r/{release}/assets/{id}`: a file of a published release (plan 13.1). It answers only
 * for a file that release holds, so an asset no release names is never served. The original is
 * served as it is, cached for a year (the address is pinned to the release).
 */
export const GET = publicRoute(
  { cache: 'releaseKeyed', params: z.object({ release: releaseParamSchema, id: idSchema }) },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    const { bytes, mediaType } = await getReleasedFile(deps.repos, release, params.id);
    return fileResponse(bytes, mediaType, 'releaseKeyed');
  },
);
