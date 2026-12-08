import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPinnedSearch } from './pinned-search';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  search: vi.fn(),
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
vi.mock('./search', () => ({ getSearch: mocks.search }));

describe('the pinned search', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.search.mockReset();
  });

  it('reads the answer in the numbered release, kept per release and text', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.search.mockResolvedValue({ release: 4 });
    expect(await getPinnedSearch(4, 'siddiq')).toEqual({ release: 4 });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.search).toHaveBeenCalledWith('deps', 'release-4', 'siddiq');
    expect(mocks.keys).toContainEqual(['search', 'local']);
  });

  it('keys spellings that fold to the same text as one entry', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.search.mockResolvedValue({});
    await getPinnedSearch(4, '  ʿAlī  Ṣiddīq ');
    expect(mocks.search).toHaveBeenCalledWith('deps', 'release-4', 'ali siddiq');
  });

  it('does not hide a release that is not published', async () => {
    mocks.pinned.mockRejectedValue(new Error('not found'));
    await expect(getPinnedSearch(9, 'ali')).rejects.toThrow('not found');
    expect(mocks.search).not.toHaveBeenCalled();
  });
});
