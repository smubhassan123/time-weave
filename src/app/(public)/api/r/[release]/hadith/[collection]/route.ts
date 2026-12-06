import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getHadithCollection } from '@/server/public/passages';
import { collectionParamSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/hadith/{collection}`: a hadith collection's passages by number. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, collection: collectionParamSchema }),
  },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getHadithCollection(deps, release, params.collection);
  },
);
