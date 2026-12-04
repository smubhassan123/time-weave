import 'server-only';

import type { z } from 'zod';

import { cacheHeaders } from '@/server/helpers/cache-headers';
import { errorResponse } from '@/server/http';
import { latestAddress } from '@/shared/model';
import type { latestPathSchema } from '@/shared/model';

import { getCurrentReleaseNumber } from './release';

/**
 * The redirect of an unpinned address (plan 9.1): the page `rest` names, with the query as it
 * was written, in the release that is live now. The answer changes with every publish, so it is
 * never stored.
 */
export async function redirectToLatest(
  rest: z.infer<typeof latestPathSchema>,
  search: string,
): Promise<Response> {
  try {
    const { release } = await getCurrentReleaseNumber();
    return new Response(null, {
      status: 307,
      headers: { Location: latestAddress(rest, search, release), ...cacheHeaders('noStore') },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
