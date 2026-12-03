import { cacheHeaders } from '@/server/helpers/cache-headers';
import { AppError, errorResponse } from '@/server/http';
import { getCurrentReleaseNumber } from '@/server/public/release';
import { latestAddress, latestPathSchema } from '@/shared/model';

/**
 * `GET /latest/{page}?{query}`: the unpinned form of a shared link (plan 9.1). It sends the
 * reader to the same page and query in the release that is live now, so a link to it never goes
 * stale. The answer changes with every publish, so it is never stored; the page it leads to is
 * keyed by release as usual.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ rest?: string[] }> },
): Promise<Response> {
  try {
    const rest = latestPathSchema.safeParse((await context.params).rest ?? []);
    if (!rest.success) {
      throw new AppError('not_found', 'Not found.');
    }
    const { release } = await getCurrentReleaseNumber();
    return new Response(null, {
      status: 307,
      headers: {
        Location: latestAddress(rest.data, new URL(request.url).search, release),
        ...cacheHeaders('noStore'),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
