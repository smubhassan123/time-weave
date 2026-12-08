import 'server-only';

/** Tenths of a millisecond, which is all a stage's duration is worth. */
const tenths = (ms: number): number => Math.round(ms * 10) / 10;

/**
 * Times the stages of one check, save or publish (M74). The one implementation: `time` runs a
 * stage and adds its duration, `countRead` notes one read and its rows, and the result goes to
 * a metric line (`fields`, for `logMetric`) or to an operation's report (`timings`). The clock
 * is passed in so a test can make it stand still.
 */
export function createStageTimer(now: () => number = () => performance.now()) {
  const started = now();
  const stages = new Map<string, number>();
  let requests = 0;
  let rows = 0;

  const add = (stage: string, ms: number): void => {
    stages.set(stage, (stages.get(stage) ?? 0) + ms);
  };

  const start = (stage: string): (() => void) => {
    const begun = now();
    return () => {
      add(stage, now() - begun);
    };
  };

  return {
    /** Starts timing `stage`; the function it returns stops it and adds the duration. */
    start,

    /** Runs `work` and adds how long it took to `stage`, also when it throws. */
    async time<T>(stage: string, work: () => Promise<T> | T): Promise<T> {
      const stop = start(stage);
      try {
        return await work();
      } finally {
        stop();
      }
    },

    /** Notes one repository read that returned `count` rows. */
    countRead(count: number): void {
      requests += 1;
      rows += count;
    },

    /** Milliseconds in `stage` so far, 0 when it has not run. */
    ms(stage: string): number {
      return stages.get(stage) ?? 0;
    },

    timings() {
      return {
        stages: Object.fromEntries([...stages].map(([stage, ms]) => [stage, tenths(ms)])),
        requests,
        rows,
      };
    },

    /** The measurements as the flat fields of a metric line: `totalMs`, `<stage>Ms`, `requests`, `rows`. */
    fields(): Record<string, number> {
      return {
        totalMs: tenths(now() - started),
        ...Object.fromEntries([...stages].map(([stage, ms]) => [`${stage}Ms`, tenths(ms)])),
        requests,
        rows,
      };
    },
  };
}

export type StageTimer = ReturnType<typeof createStageTimer>;

/** What a timed run measured: milliseconds per stage, and how many repository reads it made and rows they returned. Plain data, so a report can hold it. */
export type StageTimings = ReturnType<StageTimer['timings']>;
