import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getParticipants } from '@/server/public/events';
import { idSchema, nonBlankSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/events/{id}/participants?cursor=`: a page of participants (plan 9.7). */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, id: idSchema }),
    query: z.object({ cursor: nonBlankSchema.optional() }),
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getParticipants(deps, release, params.id, query.cursor);
  },
);
