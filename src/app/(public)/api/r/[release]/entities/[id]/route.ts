import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getEntity } from '@/server/public/entities';
import { idSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/entities/{id}`: a life's summary, lifespan, phases, and tenures. */
export const GET = publicRoute(
  { cache: 'releaseKeyed', params: z.object({ release: releaseParamSchema, id: idSchema }) },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getEntity(deps, release, params.id);
  },
);
