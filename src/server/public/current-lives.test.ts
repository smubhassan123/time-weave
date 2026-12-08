import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import { getCurrentLives } from './current-lives';

const mocks = vi.hoisted(() => ({
  currentNumber: vi.fn(),
  pinned: vi.fn(),
  lives: vi.fn(),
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
vi.mock('./lives', () => ({ getLives: mocks.lives }));

const notFound = () => new RepoError('not_found', { table: 'site_state', operation: 'x' }, 'none');

describe('the current lives', () => {
  beforeEach(() => {
    mocks.currentNumber.mockReset();
    mocks.pinned.mockReset();
    mocks.lives.mockReset();
  });

  it('reads the lives of the live release, kept per release number', async () => {
    mocks.currentNumber.mockResolvedValue({ release: 4 });
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.lives.mockResolvedValue({ release: 4 });
    expect(await getCurrentLives()).toEqual({ release: 4 });
    expect(mocks.lives).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['lives', 'v2', 'local']);
  });

  it('is null before the first release is published', async () => {
    mocks.currentNumber.mockRejectedValue(notFound());
    expect(await getCurrentLives()).toBeNull();
    expect(mocks.lives).not.toHaveBeenCalled();
  });

  it('does not hide a failure that is not a missing release', async () => {
    mocks.currentNumber.mockRejectedValue(new Error('database is down'));
    await expect(getCurrentLives()).rejects.toThrow('database is down');
  });
});
