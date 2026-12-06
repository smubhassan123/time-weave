import 'server-only';

import type { ServerEnv } from '@/server/env';
import { createRateLimiter } from '@/server/helpers/rate-limit';
import type { RateLimiter } from '@/server/helpers/rate-limit';

import { AppError, errorResponse } from './errors';

/**
 * Rate limiting for the public routes (plan 13.4; ADR 0004, rule 5), run by `src/proxy.ts` before
 * a page or a public API route. It is the app's own layer: counters are per server instance, in
 * memory, keyed by client address, and best-effort. The platform's rate-limit rule is the layer
 * that holds across instances (docs/operations.md, "Rate limiting").
 *
 * What is limited: every public page and public API route, `per minute` per address, and the
 * search (`/search`, `/r/{n}/search`, `/api/r/{n}/search`), which does more work per request, at
 * a lower `search per minute` as well. The author's routes and pages (`/author`), the framework's
 * own files (`/_next`) and static files are never limited here: the author is one signed-in person
 * (the sign-in has its own limit, `signInAllowed`). The health check counts like any public route,
 * which a monitor never comes near.
 */
export interface PublicRateLimits {
  /** Requests per minute per address to any public page or API route. */
  readonly perMinute: number;
  /** Requests per minute per address to the search routes, on top of the general limit. */
  readonly searchPerMinute: number;
}

export const DEFAULT_PUBLIC_RATE_LIMITS: PublicRateLimits = {
  perMinute: 300,
  searchPerMinute: 60,
};

/** The defaults, with the values the environment sets (`PUBLIC_RATE_LIMIT_PER_MINUTE`, `PUBLIC_SEARCH_RATE_LIMIT_PER_MINUTE`). */
export function publicRateLimits(env: ServerEnv): PublicRateLimits {
  return {
    perMinute: env.publicRateLimitPerMinute ?? DEFAULT_PUBLIC_RATE_LIMITS.perMinute,
    searchPerMinute:
      env.publicSearchRateLimitPerMinute ?? DEFAULT_PUBLIC_RATE_LIMITS.searchPerMinute,
  };
}

const MINUTE_MS = 60_000;
const UNLIMITED = /^\/(author|_next)(\/|$)|\.[a-z0-9]+$/iu;
const SEARCH = /^(\/r\/\d+|\/api\/r\/\d+)?\/search\/?$/u;

/** Which allowance a path counts against: the search one as well, or the general one only; `null` is not limited. */
export function rateLimitScope(pathname: string): 'search' | 'public' | null {
  if (UNLIMITED.test(pathname)) {
    return null;
  }
  return SEARCH.test(pathname) ? 'search' : 'public';
}

export type RateLimitDecision =
  | { readonly limited: false }
  | {
      readonly limited: true;
      readonly scope: 'search' | 'public';
      readonly retryAfterSeconds: number;
    };

export interface PublicRateLimit {
  /** Counts one request from `ip` to `pathname`, and says whether it must be refused. */
  check(pathname: string, ip: string): RateLimitDecision;
}

/** The limiters of the two allowances, over a clock that gives milliseconds. */
export function createPublicRateLimit(
  limits: PublicRateLimits,
  now: () => number,
): PublicRateLimit {
  const general: RateLimiter = createRateLimiter({ limit: limits.perMinute, windowMs: MINUTE_MS });
  const search: RateLimiter = createRateLimiter({
    limit: limits.searchPerMinute,
    windowMs: MINUTE_MS,
  });
  return {
    check(pathname, ip) {
      const scope = rateLimitScope(pathname);
      if (scope === null) {
        return { limited: false };
      }
      const at = now();
      const overall = general.check(ip, at);
      if (!overall.allowed) {
        return { limited: true, scope: 'public', retryAfterSeconds: overall.retryAfterSeconds };
      }
      if (scope === 'search') {
        const found = search.check(ip, at);
        if (!found.allowed) {
          return { limited: true, scope: 'search', retryAfterSeconds: found.retryAfterSeconds };
        }
      }
      return { limited: false };
    },
  };
}

/** The limiter for the running app (its clock is the system's). */
export function publicRateLimitOf(env: ServerEnv): PublicRateLimit {
  return createPublicRateLimit(publicRateLimits(env), Date.now);
}

/**
 * The 429 answer: the app's one error body for an API route, a line of text for a page, and
 * `Retry-After` on both. Never cached.
 */
export function rateLimitedResponse(pathname: string, retryAfterSeconds: number): Response {
  const message = `Too many requests. Try again in ${String(retryAfterSeconds)} seconds.`;
  const response = pathname.startsWith('/api/')
    ? errorResponse(new AppError('rate_limited', message))
    : new Response(message, {
        status: 429,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
  response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}
