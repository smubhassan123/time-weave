import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAutosaver } from './autosave';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const write = vi.fn((_value: string) => Promise.resolve());
  const saver = createAutosaver<string>({ pauseMs: 3000, maxWaitMs: 10_000, write });
  return { write, saver };
}

describe('the autosaver', () => {
  it('writes nothing while the author is typing, and the latest text once they pause', async () => {
    const { write, saver } = setup();
    for (const text of ['a', 'ab', 'abc', 'abcd']) {
      saver.change(text);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('abcd');
  });

  it('makes one write for a hundred changes, not one per change', async () => {
    const { write, saver } = setup();
    for (let count = 0; count < 100; count++) {
      saver.change(`text ${String(count)}`);
    }
    await vi.advanceTimersByTimeAsync(3000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('text 99');
  });

  it('still writes while typing goes on without a pause, at the longest wait', async () => {
    const { write, saver } = setup();
    for (let second = 0; second < 11; second++) {
      saver.change(`second ${String(second)}`);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('second 9');
  });

  it('writes the latest text at once when the editor is left, and only if there is some', async () => {
    const { write, saver } = setup();
    await saver.flush();
    expect(write).not.toHaveBeenCalled();
    saver.change('unsaved');
    await saver.flush();
    expect(write).toHaveBeenCalledWith('unsaved');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('forgets text a version has since replaced', async () => {
    const { write, saver } = setup();
    saver.change('now in a version');
    saver.cancel();
    await vi.advanceTimersByTimeAsync(60_000);
    await saver.flush();
    expect(write).not.toHaveBeenCalled();
  });
});
