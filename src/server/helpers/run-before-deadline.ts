import 'server-only';

/** How a run of tasks ended: how many finished, the errors of those that failed, and how many were never started. */
export interface DeadlineRun {
  readonly done: number;
  readonly failures: readonly unknown[];
  readonly skipped: number;
}

/**
 * Runs `tasks` with up to `parallel` at once and starts no new one at or after `deadline` (a time
 * from `now`, in milliseconds). A task already running is waited for, so the run ends a task's
 * length after the deadline at most. A task that throws does not stop the others: its error is
 * returned in `failures`, and this function itself never throws.
 */
export async function runBeforeDeadline(
  tasks: readonly (() => Promise<unknown>)[],
  options: { readonly parallel: number; readonly deadline: number; readonly now: () => number },
): Promise<DeadlineRun> {
  const queue = [...tasks];
  let done = 0;
  const failures: unknown[] = [];
  const worker = async () => {
    while (options.now() < options.deadline) {
      const task = queue.shift();
      if (task === undefined) {
        return;
      }
      try {
        await task();
        done += 1;
      } catch (error) {
        failures.push(error);
      }
    }
  };
  await Promise.all(Array.from({ length: options.parallel }, worker));
  return { done, failures, skipped: queue.length };
}
