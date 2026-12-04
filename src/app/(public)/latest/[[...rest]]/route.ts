import { AppError, errorResponse } from '@/server/http';
import { redirectToLatest } from '@/server/public/latest-redirect';
import { latestPathSchema } from '@/shared/model';

/**
 * `GET /latest/{page}?{query}`: the unpinned form of a shared link (plan 9.1). It sends the
 * reader to the same page and query in the release that is live now, so a link to it never goes
 * stale.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ rest?: string[] }> },
): Promise<Response> {
  const rest = latestPathSchema.safeParse((await context.params).rest ?? []);
  return rest.success
    ? redirectToLatest(rest.data, new URL(request.url).search)
    : errorResponse(new AppError('not_found', 'Not found.'));
}
