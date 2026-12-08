import { afterEach, describe, expect, it, vi } from 'vitest';

const calls: { keys: string[]; options: unknown }[] = [];

vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keys: string[], options: unknown) => {
    calls.push({ keys, options });
    return fn;
  },
}));

const { cachePerDeploy } = await import('./cache-per-deploy');

describe('cachePerDeploy', () => {
  afterEach(() => {
    calls.length = 0;
    vi.unstubAllEnvs();
  });

  it('adds the deploy commit to the key, so a new deploy never reads an older one’s entries', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc123');
    const read = cachePerDeploy((n: number) => Promise.resolve(n * 2), ['person'], { tags: ['t'] });
    expect(calls).toEqual([{ keys: ['person', 'abc123'], options: { tags: ['t'] } }]);
    await expect(read(2)).resolves.toBe(4);
  });

  it('uses one local key when there is no commit', () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', undefined);
    cachePerDeploy(() => Promise.resolve(1), ['home']);
    expect(calls[0]?.keys).toEqual(['home', 'local']);
  });
});
