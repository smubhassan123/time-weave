import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getSurah } from '@/server/public/passages';
import { releaseParamSchema, surahParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/quran/{surah}`: a surah's passages in ayah order, with their events or era. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, surah: surahParamSchema }),
  },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getSurah(deps, release, params.surah);
  },
);
