import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { getComparison } from '@/server/public/comparison';
import { pinnedRelease } from '@/server/public/deps';
import { comparisonQuerySchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/comparison?entities=a,b&from=&to=&mode=&cursor=`: lanes, events, and bands for a viewport. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema }),
    query: comparisonQuerySchema,
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getComparison(deps, release, {
      entities: query.entities,
      from: query.from,
      to: query.to,
      mode: query.mode,
      cursor: query.cursor,
    });
  },
);
