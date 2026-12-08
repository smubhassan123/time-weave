import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPinnedWeave } from './pinned-weave';

const mocks = vi.hoisted(() => ({
  pinned: vi.fn(),
  weave: vi.fn(),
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
vi.mock('./weave', () => ({ getWeave: mocks.weave }));

const request = { entities: ['a', 'b'], from: undefined, to: undefined, mode: 'lanes' } as const;

describe('the pinned weave', () => {
  beforeEach(() => {
    mocks.pinned.mockReset();
    mocks.weave.mockReset();
  });

  it('reads the weave of the selection in the numbered release, kept per release and selection', async () => {
    mocks.pinned.mockResolvedValue({ deps: 'deps', release: 'release-4' });
    mocks.weave.mockResolvedValue({ release: 4 });
    expect(await getPinnedWeave(4, request)).toEqual({ release: 4 });
    expect(mocks.pinned).toHaveBeenCalledWith(4);
    expect(mocks.weave).toHaveBeenCalledWith('deps', 'release-4', request);
    expect(mocks.keys).toContainEqual(['weave', 'local']);
  });

  it('does not hide a release that is not published', async () => {
    mocks.pinned.mockRejectedValue(new Error('not found'));
    await expect(getPinnedWeave(9, request)).rejects.toThrow('not found');
    expect(mocks.weave).not.toHaveBeenCalled();
  });
});
