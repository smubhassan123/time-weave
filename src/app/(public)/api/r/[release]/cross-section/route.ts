import { z } from 'zod';

import { publicRoute } from '@/server/http';
import { getCrossSection } from '@/server/public/cross-section';
import { pinnedRelease } from '@/server/public/deps';
import { crossSectionQuerySchema, releaseParamSchema } from '@/shared/model';

/** `GET /api/r/{release}/cross-section?entities=&at=&ages=`: who was alive, their ages, roles, offices, and era at a moment. */
export const GET = publicRoute(
  {
    cache: 'releaseKeyed',
    params: z.object({ release: releaseParamSchema }),
    query: crossSectionQuerySchema,
  },
  async ({ params, query }) => {
    const { deps, release } = await pinnedRelease(params.release);
    return getCrossSection(deps, release, query);
  },
);
