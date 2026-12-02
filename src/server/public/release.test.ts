import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CURRENT_RELEASE_CACHE_TAG } from '@/server/release/purge';

import { getCurrentReleaseNumber } from './release';

const cached = vi.hoisted(() => ({
  calls: [] as { keys: readonly string[]; options: { tags?: string[] } }[],
}));
const currentRelease = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({
  unstable_cache: (
    fn: () => Promise<unknown>,
    keys: readonly string[],
    options: { tags?: string[] },
  ) => {
    cached.calls.push({ keys, options });
    return fn;
  },
  revalidateTag: vi.fn(),
}));
vi.mock('@/server/repo/public-reads', () => ({
  publicRepos: () => ({ currentRelease }),
}));

describe('the current release', () => {
  beforeEach(() => {
    currentRelease.mockReset();
  });

  it('is cached under the tag a publish purges', () => {
    expect(cached.calls).toHaveLength(1);
    expect(cached.calls[0]?.options.tags).toEqual([CURRENT_RELEASE_CACHE_TAG]);
  });

  it('is the number the live pointer names', async () => {
    currentRelease.mockResolvedValue({ id: 'r-9', number: 9, normalizerVersion: '1' });
    expect(await getCurrentReleaseNumber()).toEqual({ release: 9 });
  });

  it('passes the error through when no release is live yet', async () => {
    currentRelease.mockRejectedValue(new Error('no release yet'));
    await expect(getCurrentReleaseNumber()).rejects.toThrow('no release yet');
  });
});
