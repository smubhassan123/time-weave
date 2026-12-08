import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { serverEnv } from '@/server/env';
import { clientIp } from '@/server/helpers/client-ip';
import { logMetric, routeName } from '@/server/helpers/log-metric';
import { publicRateLimitOf, rateLimitedResponse } from '@/server/http/public-rate-limit';
import type { PublicRateLimit } from '@/server/http/public-rate-limit';
import { PREVIEW_SEGMENT } from '@/shared/model';

/**
 * Rate limiting for the public routes (plan 13.4, M48; Next.js calls this file `proxy`, the
 * old `middleware`). It runs before every page and public API route, counts the request against
 * the client's address (`src/server/http/public-rate-limit.ts`), and answers 429 with
 * `Retry-After` when the address is over its allowance. The counters are in this instance's
 * memory: nothing is stored, and nothing about a reader is kept (ADR 0001, ADR 0004).
 */
let limit: PublicRateLimit | undefined;

/**
 * The author's preview (M70) is the release `preview`, and the public paths never reach it: it is
 * opened as `/author/preview/…`, which `next.config.ts` rewrites to these paths after the proxy
 * (and `/author` is outside its matcher). Asked for directly, they are not there.
 */
const DIRECT_PREVIEW = new RegExp(`^/(?:api/)?r/${PREVIEW_SEGMENT}(?:/|$)`);

export function proxy(request: NextRequest): Response {
  limit ??= publicRateLimitOf(serverEnv());
  const { pathname } = request.nextUrl;
  if (DIRECT_PREVIEW.test(pathname)) {
    return new NextResponse(null, { status: 404 });
  }
  const decision = limit.check(pathname, clientIp(request.headers));
  if (!decision.limited) {
    return NextResponse.next();
  }
  logMetric('rate_limited', {
    route: routeName(pathname),
    scope: decision.scope,
    retryAfterSeconds: decision.retryAfterSeconds,
  });
  return rateLimitedResponse(pathname, decision.retryAfterSeconds);
}

// Everything except the author's routes and the framework's files. Static files
// that sit in `public/` are skipped by their extension in `rateLimitScope`.
export const config = {
  matcher: ['/((?!author|_next).*)'],
};
