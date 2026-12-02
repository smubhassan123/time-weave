import { describe, expect, it, vi } from 'vitest';

import { CURRENT_RELEASE_CACHE_TAG, purgeCurrentReleaseCache } from './purge';

const revalidateTag = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({ revalidateTag }));

describe('the cache purge', () => {
  it('expires the tag of the release-independent routes at once', () => {
    purgeCurrentReleaseCache();
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith(CURRENT_RELEASE_CACHE_TAG, { expire: 0 });
  });

  it('lets a failure of the cache reach the caller', () => {
    revalidateTag.mockImplementationOnce(() => {
      throw new Error('no request context');
    });
    expect(() => {
      purgeCurrentReleaseCache();
    }).toThrow('no request context');
  });
});
