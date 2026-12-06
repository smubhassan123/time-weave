import { describe, expect, it } from 'vitest';

import { runBeforeDeadline } from './run-before-deadline';

/** A clock the tasks move: each task takes `cost` milliseconds of it. */
function fakeClock() {
  const clock = { time: 0, now: () => clock.time };
  return clock;
}

describe('runBeforeDeadline', () => {
  it('runs every task when the deadline is far', async () => {
    const clock = fakeClock();
    const ran: number[] = [];
    const tasks = [1, 2, 3].map((n) => () => {
      ran.push(n);
      return Promise.resolve();
    });
    const run = await runBeforeDeadline(tasks, { parallel: 2, deadline: 1000, now: clock.now });
    expect(ran.sort()).toEqual([1, 2, 3]);
    expect(run).toEqual({ done: 3, failures: [], skipped: 0 });
  });

  it('never has more than `parallel` tasks running at once', async () => {
    const clock = fakeClock();
    let running = 0;
    let most = 0;
    const task = async () => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      await Promise.resolve();
      running -= 1;
    };
    await runBeforeDeadline(
      Array.from({ length: 9 }, () => task),
      {
        parallel: 3,
        deadline: 1000,
        now: clock.now,
      },
    );
    expect(most).toBe(3);
  });

  it('starts no task at or after the deadline, and counts the ones left', async () => {
    const clock = fakeClock();
    const ran: number[] = [];
    const tasks = [1, 2, 3, 4, 5].map((n) => () => {
      ran.push(n);
      clock.time += 10;
      return Promise.resolve();
    });
    const run = await runBeforeDeadline(tasks, { parallel: 1, deadline: 30, now: clock.now });
    expect(ran).toEqual([1, 2, 3]);
    expect(run).toEqual({ done: 3, failures: [], skipped: 2 });
  });

  it('starts nothing when the deadline has passed', async () => {
    const clock = fakeClock();
    const run = await runBeforeDeadline([() => Promise.resolve()], {
      parallel: 2,
      deadline: 0,
      now: clock.now,
    });
    expect(run).toEqual({ done: 0, failures: [], skipped: 1 });
  });

  it('returns the errors of failing tasks and still runs the rest', async () => {
    const clock = fakeClock();
    const boom = new Error('boom');
    const run = await runBeforeDeadline(
      [() => Promise.resolve(), () => Promise.reject(boom), () => Promise.resolve()],
      { parallel: 1, deadline: 1000, now: clock.now },
    );
    expect(run).toEqual({ done: 2, failures: [boom], skipped: 0 });
  });
});
