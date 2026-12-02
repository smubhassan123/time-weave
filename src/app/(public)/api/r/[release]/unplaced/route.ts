import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getUnplaced } from '@/server/public/unplaced';
import { entityListSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/unplaced?entities=a,b`: relative-order groups with no calendar bounds. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema }),
    query: z.object({ entities: entityListSchema }),
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getUnplaced(deps, release, query.entities);
  },
);
