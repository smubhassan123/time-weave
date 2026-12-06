import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getQuran } from '@/server/public/passages';
import { releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/quran`: the 114 surahs with how many passages the release has of each. */
export const GET = publicRoute(
  { cache: 'releaseKeyed', params: z.object({ release: releaseParamSchema }) },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getQuran(deps, release);
  },
);
