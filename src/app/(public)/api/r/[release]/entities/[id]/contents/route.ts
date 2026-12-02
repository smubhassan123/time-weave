import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getContents } from '@/server/public/entities';
import { contentsOrderSchema, idSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/entities/{id}/contents?order=time|telling&path=`: a life's chapters and events. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, id: idSchema }),
    query: z.object({
      order: contentsOrderSchema.default('time'),
      path: idSchema.optional(),
    }),
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getContents(deps, release, params.id, { order: query.order, path: query.path });
  },
);
