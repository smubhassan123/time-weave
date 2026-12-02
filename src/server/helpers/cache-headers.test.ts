import { describe, expect, it } from 'vitest';

import { CACHE_CONTROL, cacheHeaders } from './cache-headers';

describe('cacheHeaders', () => {
  it('caches a release-keyed response for a year and never revalidates it', () => {
    const header = cacheHeaders('releaseKeyed')['Cache-Control'];
    expect(header).toBe('public, max-age=31536000, s-maxage=31536000, immutable');
  });

  it('caches /releases/current briefly at the CDN and always revalidates in browsers', () => {
    const header = cacheHeaders('currentRelease')['Cache-Control'];
    expect(header).toBe('public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  });

  it('never stores a response under noStore', () => {
    expect(cacheHeaders('noStore')).toEqual({ 'Cache-Control': 'no-store' });
  });

  it('returns a header object that can initialise a Response', () => {
    const response = new Response('{}', { headers: cacheHeaders('currentRelease') });
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.currentRelease);
  });

  it('keeps the current-release lifetime far shorter than the release-keyed one', () => {
    const maxAge = (value: string): number => Number(/s-maxage=(\d+)/.exec(value)?.[1]);
    expect(maxAge(CACHE_CONTROL.currentRelease)).toBeLessThan(maxAge(CACHE_CONTROL.releaseKeyed));
    expect(CACHE_CONTROL.currentRelease).not.toContain('immutable');
  });
});
