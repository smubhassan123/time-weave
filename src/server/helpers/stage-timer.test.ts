import { describe, expect, it } from 'vitest';

import { createStageTimer } from './stage-timer';

/** A clock that moves only when the test says so. */
function clock() {
  const state = { ms: 1000 };
  return { now: () => state.ms, advance: (ms: number) => (state.ms += ms) };
}

describe('the stage timer', () => {
  it('reports the duration of each stage it timed, and the total since it was made', async () => {
    const time = clock();
    const timer = createStageTimer(time.now);
    await timer.time('manifest', () => {
      time.advance(120);
    });
    await timer.time('solve', () => {
      time.advance(30.04);
    });
    expect(timer.timings()).toEqual({ stages: { manifest: 120, solve: 30 }, requests: 0, rows: 0 });
    expect(timer.fields()).toEqual({
      totalMs: 150,
      manifestMs: 120,
      solveMs: 30,
      requests: 0,
      rows: 0,
    });
  });

  it('adds up a stage that runs more than once', async () => {
    const time = clock();
    const timer = createStageTimer(time.now);
    await timer.time('manifest', () => time.advance(10));
    await timer.time('manifest', () => time.advance(5));
    expect(timer.ms('manifest')).toBe(15);
    expect(timer.ms('write')).toBe(0);
  });

  it('times a stage that waits, and one that throws', async () => {
    const time = clock();
    const timer = createStageTimer(time.now);
    await timer.time('save', async () => {
      await Promise.resolve();
      time.advance(40);
    });
    await expect(
      timer.time('write', () => {
        time.advance(7);
        throw new Error('disk full');
      }),
    ).rejects.toThrow('disk full');
    expect(timer.timings().stages).toEqual({ save: 40, write: 7 });
  });

  it('times a stretch of plain code between start and stop', () => {
    const time = clock();
    const timer = createStageTimer(time.now);
    const stop = timer.start('derive');
    time.advance(12);
    stop();
    expect(timer.ms('derive')).toBe(12);
  });

  it('counts the repository reads and the rows they returned', () => {
    const timer = createStageTimer(clock().now);
    timer.countRead(40);
    timer.countRead(0);
    timer.countRead(2);
    expect(timer.timings()).toMatchObject({ requests: 3, rows: 42 });
    expect(timer.fields()).toMatchObject({ requests: 3, rows: 42 });
  });
});
