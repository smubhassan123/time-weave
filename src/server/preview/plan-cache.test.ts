import { describe, expect, it, vi } from 'vitest';

import { createPlanCache } from './plan-cache';

const cache = () =>
  createPlanCache<{ readonly n: number; readonly ready: boolean }>((a) => a.ready);

/** A builder that counts how many times it was asked. */
function builder(ready = true) {
  const build = vi.fn(() => Promise.resolve({ n: build.mock.calls.length, ready }));
  return build;
}

describe('the plan cache', () => {
  it('builds once for one key, however many ask, even at the same time', async () => {
    const build = builder();
    const kept = cache();
    const answers = await Promise.all([kept(true, 'edit-1', build), kept(true, 'edit-1', build)]);
    expect(await kept(true, 'edit-1', build)).toBe(answers[0]);
    expect(answers[1]).toBe(answers[0]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('builds again for a new key, which a save makes, and keeps only the newest', async () => {
    const build = builder();
    const kept = cache();
    const first = await kept(true, 'edit-1', build);
    const second = await kept(true, 'edit-2', build);
    expect(second.n).toBe(2);
    expect(second).not.toBe(first);
    expect(await kept(true, 'edit-2', build)).toBe(second);
    // The older key is not kept: asking for it again plans again.
    await kept(true, 'edit-1', build);
    expect(build).toHaveBeenCalledTimes(3);
  });

  it('keeps one answer for each drafts setting', async () => {
    const build = builder();
    const kept = cache();
    const withDrafts = await kept(true, 'edit-1', build);
    const without = await kept(false, 'edit-1', build);
    expect(without).not.toBe(withDrafts);
    expect(await kept(true, 'edit-1', build)).toBe(withDrafts);
    expect(await kept(false, 'edit-1', build)).toBe(without);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('does not keep an answer it was told not to (a blocked plan), so it is asked for again', async () => {
    const build = builder(false);
    const kept = cache();
    await kept(true, 'edit-1', build);
    await kept(true, 'edit-1', build);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failure, and the next ask builds again', async () => {
    const build = vi
      .fn<() => Promise<{ n: number; ready: boolean }>>()
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValue({ n: 2, ready: true });
    const kept = cache();
    await expect(kept(true, 'edit-1', build)).rejects.toThrow('database down');
    await expect(kept(true, 'edit-1', build)).resolves.toEqual({ n: 2, ready: true });
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('does not keep a build that throws at once', async () => {
    const build = vi
      .fn<() => Promise<{ n: number; ready: boolean }>>()
      .mockImplementationOnce(() => {
        throw new Error('at once');
      })
      .mockResolvedValue({ n: 2, ready: true });
    const kept = cache();
    await expect(kept(true, 'edit-1', build)).rejects.toThrow('at once');
    await expect(kept(true, 'edit-1', build)).resolves.toEqual({ n: 2, ready: true });
  });
});
