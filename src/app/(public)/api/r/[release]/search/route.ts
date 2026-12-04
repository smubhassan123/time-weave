import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getSearch } from '@/server/public/search';
import { releaseParamSchema, searchQuerySchema } from '@/shared/model';

/** `GET /api/r/{release}/search?q=`: lives, events, places, and reading paths that answer a text. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema }),
    query: searchQuerySchema,
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getSearch(deps, release, query.q);
  },
);
