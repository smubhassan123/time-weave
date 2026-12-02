import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getOrder } from '@/server/public/order';
import { endpointRefSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/order?a={event}.start&b={event}.end`: what is known about the order of two endpoints. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema }),
    query: z.object({ a: endpointRefSchema, b: endpointRefSchema }),
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getOrder(deps, release, query.a, query.b);
  },
);
