import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getReleaseWeavePeriods } from './current-weave-periods';

const mocks = vi.hoisted(() => ({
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
vi.mock('./deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('./weave-periods', () => ({ getWeavePeriods: mocks.periods }));

describe('the periods of a release', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.periods.mockReset();
  });

  it('reads the periods of the release with that number, kept per release under their own key', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.periods.mockResolvedValue({ release: 4, periods: [] });
    expect(await getReleaseWeavePeriods(4)).toEqual({ release: 4, periods: [] });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.periods).toHaveBeenCalledWith('deps', 'release-4');
    expect(mocks.keys).toContainEqual(['weave-periods', 'v1', 'local']);
  });
});
