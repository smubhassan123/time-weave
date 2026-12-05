import { describe, expect, it } from 'vitest';

import { apiErrorBodySchema } from '@/shared/model';

import {
  DEFAULT_PUBLIC_RATE_LIMITS,
  createPublicRateLimit,
  publicRateLimits,
  rateLimitScope,
  rateLimitedResponse,
} from './public-rate-limit';

const LIMITS = { perMinute: 3, searchPerMinute: 2 };

function limiter(limits = LIMITS) {
  const clock = { ms: 0 };
  return { clock, limit: createPublicRateLimit(limits, () => clock.ms) };
}

describe('which paths are limited', () => {
  it.each([
    ['/', 'public'],
    ['/r/42', 'public'],
    ['/r/42/lives/abu-bakr', 'public'],
    ['/api/r/42/events/abc', 'public'],
    ['/api/releases/current', 'public'],
    ['/latest/weave', 'public'],
    ['/search', 'search'],
    ['/r/42/search', 'search'],
    ['/api/r/42/search', 'search'],
    ['/api/r/42/search/', 'search'],
  ] as const)('%s counts against the %s allowance', (path, scope) => {
    expect(rateLimitScope(path)).toBe(scope);
  });

  it.each([
    '/author',
    '/author/releases',
    '/author/sign-in',
    '/_next/static/chunk.js',
    '/api/health',
    '/favicon.ico',
    '/robots.txt',
    '/r/42/assets/abc.png',
  ])('%s is never limited', (path) => {
    expect(rateLimitScope(path)).toBeNull();
  });
});

describe('the public rate limit', () => {
  it('allows the limit per address per minute, then refuses with Retry-After', () => {
    const { limit } = limiter();
    for (let n = 0; n < 3; n += 1) {
      expect(limit.check('/r/1', '203.0.113.1')).toEqual({ limited: false });
    }
    expect(limit.check('/r/1', '203.0.113.1')).toEqual({
      limited: true,
      scope: 'public',
      retryAfterSeconds: 60,
    });
  });

  it('counts pages and the public API together, and each address on its own', () => {
    const { limit } = limiter();
    limit.check('/r/1', 'a');
    limit.check('/api/r/1/order', 'a');
    limit.check('/api/releases/current', 'a');
    expect(limit.check('/r/1', 'a').limited).toBe(true);
    expect(limit.check('/r/1', 'b').limited).toBe(false);
  });

  it('allows a new minute its full allowance', () => {
    const { limit, clock } = limiter();
    for (let n = 0; n < 4; n += 1) {
      limit.check('/r/1', 'a');
    }
    clock.ms = 60_000;
    expect(limit.check('/r/1', 'a').limited).toBe(false);
  });

  it('limits the search lower than the rest, and counts it in the general allowance too', () => {
    const { limit } = limiter();
    expect(limit.check('/search', 'a').limited).toBe(false);
    expect(limit.check('/r/1/search', 'a').limited).toBe(false);
    expect(limit.check('/api/r/1/search', 'a')).toMatchObject({ limited: true, scope: 'search' });
    // Two searches and the refused one used the general allowance of 3; so did nothing else yet.
    expect(limit.check('/r/1', 'a').limited).toBe(true);
  });

  it('does not count paths it never limits', () => {
    const { limit } = limiter();
    for (let n = 0; n < 10; n += 1) {
      expect(limit.check('/author/releases', 'a').limited).toBe(false);
      expect(limit.check('/api/health', 'a').limited).toBe(false);
    }
    expect(limit.check('/r/1', 'a').limited).toBe(false);
  });
});

describe('the limits', () => {
  it('are 300 and 60 per minute unless the environment sets them', () => {
    const env = { supabaseUrl: 'x', supabaseAnonKey: 'y', supabaseServiceRoleKey: 'z' };
    expect(publicRateLimits(env)).toEqual(DEFAULT_PUBLIC_RATE_LIMITS);
    expect(DEFAULT_PUBLIC_RATE_LIMITS).toEqual({ perMinute: 300, searchPerMinute: 60 });
    expect(
      publicRateLimits({ ...env, publicRateLimitPerMinute: 10, publicSearchRateLimitPerMinute: 2 }),
    ).toEqual({ perMinute: 10, searchPerMinute: 2 });
  });
});

describe('the 429 answer', () => {
  it('is the app error body with Retry-After for an API route', async () => {
    const response = rateLimitedResponse('/api/r/1/order', 17);
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('17');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(apiErrorBodySchema.parse(await response.json()).error.code).toBe('rate_limited');
  });

  it('is a line of text with Retry-After for a page', async () => {
    const response = rateLimitedResponse('/r/1/lives/x', 5);
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('5');
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toContain('Try again in 5 seconds');
  });
});
