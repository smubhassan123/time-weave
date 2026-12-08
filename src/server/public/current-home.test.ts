import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import { getCurrentHome, getReleaseHome } from './current-home';

const mocks = vi.hoisted(() => ({
  currentNumber: vi.fn(),
  pinned: vi.fn(),
  home: vi.fn(),
  keys: [] as string[][],
}));

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[]) => {
    mocks.keys = [...mocks.keys, keys];
    return fn;
  },
  revalidateTag: vi.fn(),
}));
vi.mock('./release', () => ({ getCurrentReleaseNumber: mocks.currentNumber }));
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./home', () => ({ getHome: mocks.home }));

const notFound = () => new RepoError('not_found', { table: 'site_state', operation: 'x' }, 'none');

describe('the current home', () => {
  beforeEach(() => {
    mocks.currentNumber.mockReset();
    mocks.pinned.mockReset();
    mocks.home.mockReset();
  });

  it('reads the home of the live release, kept per release number', async () => {
    mocks.currentNumber.mockResolvedValue({ release: 4 });
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.home.mockResolvedValue({ release: 4 });
    expect(await getCurrentHome()).toEqual({ release: 4 });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.home).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['home', 'local']);
  });

  it('reads the home of the numbered release, in the same cache entry', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-2' });
    mocks.home.mockResolvedValue({ release: 2 });
    expect(await getReleaseHome(2)).toEqual({ release: 2 });
    expect(mocks.pinned).toHaveBeenCalledWith(2);
  });

  it('is null before the first release is published', async () => {
    mocks.currentNumber.mockRejectedValue(notFound());
    expect(await getCurrentHome()).toBeNull();
    expect(mocks.home).not.toHaveBeenCalled();
  });

  it('does not hide a failure that is not a missing release', async () => {
    mocks.currentNumber.mockRejectedValue(new Error('database is down'));
    await expect(getCurrentHome()).rejects.toThrow('database is down');
  });
});
