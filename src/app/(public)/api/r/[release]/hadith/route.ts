import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getHadithIndex } from '@/server/public/passages';
import { releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/hadith`: the hadith collections the release has a passage of, with how many. */
export const GET = publicRoute(
  { cache: 'releaseKeyed', params: z.object({ release: releaseParamSchema }) },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getHadithIndex(deps, release);
  },
);
