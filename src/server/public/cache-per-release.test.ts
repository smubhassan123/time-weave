import { afterEach, describe, expect, it, vi } from 'vitest';

const calls: { keys: string[]; options: unknown }[] = [];
const cachedReads = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[], options: unknown) => {
    calls.push({ keys, options });
    return (...args: unknown[]) => {
      cachedReads(...args);
      return fn(...args);
    };
  },
}));

const { cachePerRelease } = await import('./cache-per-release');

describe('cachePerRelease', () => {
  afterEach(() => {
    calls.length = 0;
    cachedReads.mockReset();
  });

  it('caches a published release as cachePerDeploy does', async () => {
    const read = cachePerRelease(
      (release: number, word: string) => Promise.resolve(`${word}${String(release)}`),
      ['x'],
      {
        tags: ['t'],
      },
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options).toEqual({ tags: ['t'] });
    await expect(read(3, 'a')).resolves.toBe('a3');
    expect(cachedReads).toHaveBeenCalledWith(3, 'a');
  });

  it('never puts the preview, release 0, in the data cache', async () => {
    const inner = vi.fn((release: number) => Promise.resolve(release));
    const read = cachePerRelease(inner, ['x']);
    await expect(read(0)).resolves.toBe(0);
    expect(inner).toHaveBeenCalledWith(0);
    expect(cachedReads).not.toHaveBeenCalled();
  });
});
