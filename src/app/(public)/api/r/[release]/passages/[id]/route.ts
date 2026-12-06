import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { pinnedRelease } from '@/server/public/deps';
import { getPassage } from '@/server/public/passages';
import { idSchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/passages/{id}`: one passage with its source, note, and events in time order. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema, id: idSchema }),
  },
  async ({ params }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getPassage(deps, release, params.id);
  },
);
