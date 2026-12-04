import { redirectToLatest } from '@/server/public/latest-redirect';

/**
 * `GET /search?q=`: the shell's search field has no release in its address, so it goes to the
 * search page of the release that is live now, with the same query.
 */
export function GET(request: Request): Promise<Response> {
  return redirectToLatest(['search'], new URL(request.url).search);
}
