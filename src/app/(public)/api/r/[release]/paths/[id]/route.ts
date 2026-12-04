import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getPath } from '@/server/public/paths';
import { idSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/paths/{id}`: a reading path with its notes and the timing of its events. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, id: idSchema }),
  },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getPath(deps, release, params.id);
  },
);
