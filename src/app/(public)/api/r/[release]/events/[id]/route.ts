import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { getReleaseEvent } from '@/server/public/current-event';
import { pinnedRelease } from '@/server/public/deps';
import { getEvent } from '@/server/public/events';
import { idSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/events/{id}?perspective=`: an event, led by one participant's part (plan 2.9). */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, id: idSchema }),
    query: z.object({ perspective: idSchema.optional() }),
  },
  async ({ params, query }) => {
    // The neutral view is the one warmed at publish, and the one the weave opens.
    if (query.perspective === undefined) {
      return getReleaseEvent(params.release, params.id);
    }
    const { deps, release } = await pinnedRelease(params.release);
    return getEvent(deps, release, params.id, query.perspective);
  },
);
