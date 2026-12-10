import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';

import { getCurrentWeavePeriods, getReleaseWeavePeriods } from './current-weave-periods';

const mocks = vi.hoisted(() => ({
  currentNumber: vi.fn(),
  pinned: vi.fn(),
  periods: vi.fn(),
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
vi.mock('./weave-periods', () => ({ getWeavePeriods: mocks.periods }));

const notFound = () => new RepoError('not_found', { table: 'site_state', operation: 'x' }, 'none');

describe('the periods of the live release', () => {
  beforeEach(() => {
    mocks.currentNumber.mockReset();
    mocks.pinned.mockReset();
    mocks.periods.mockReset();
  });

  it('reads the periods of the live release, kept per release under their own key', async () => {
    mocks.currentNumber.mockResolvedValue({ release: 4 });
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.periods.mockResolvedValue({ release: 4, periods: [] });
    expect(await getCurrentWeavePeriods()).toEqual({ release: 4, periods: [] });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.periods).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['weave-periods', 'v1', 'local']);
  });

  it('reads the release with a given number, which warming and a pinned link use', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-2' });
    mocks.periods.mockResolvedValue({ release: 2, periods: [] });
    await getReleaseWeavePeriods(2);
    expect(mocks.currentNumber).not.toHaveBeenCalled();
    expect(mocks.pinned).toHaveBeenCalledWith(2);
  });

  it('is null before the first release is published, and shows any other failure', async () => {
    mocks.currentNumber.mockRejectedValue(notFound());
    expect(await getCurrentWeavePeriods()).toBeNull();
    expect(mocks.periods).not.toHaveBeenCalled();
    mocks.currentNumber.mockRejectedValue(new Error('database is down'));
    await expect(getCurrentWeavePeriods()).rejects.toThrow('database is down');
  });
});
