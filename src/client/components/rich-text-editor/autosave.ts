/**
 * Keeps the editor's text without writing a version (plan 7.9, "Saving and undo"): a change is
 * written a few seconds after the last one, and at least every `maxWaitMs` while the author
 * keeps typing. Many changes make one write of the latest text, and a pause never makes more
 * than that: this only ever calls `write`, which keeps a working copy.
 */
export interface Autosaver<T> {
  /** The text changed. It is written after a pause, or when the longest wait is up. */
  change: (value: T) => void;
  /** Writes the latest unwritten text now, if there is any (leaving the editor). */
  flush: () => Promise<void>;
  /** Forgets unwritten text: a version has been written, so a copy of it is not needed. */
  cancel: () => void;
}

export interface AutosaveOptions<T> {
  readonly pauseMs: number;
  readonly maxWaitMs: number;
  readonly write: (value: T) => Promise<void>;
}

export function createAutosaver<T>(options: AutosaveOptions<T>): Autosaver<T> {
  let pending: { readonly value: T } | null = null;
  let pause: ReturnType<typeof setTimeout> | null = null;
  let longest: ReturnType<typeof setTimeout> | null = null;

  const stopTimers = () => {
    if (pause !== null) {
      clearTimeout(pause);
    }
    if (longest !== null) {
      clearTimeout(longest);
    }
    pause = null;
    longest = null;
  };

  const flush = async (): Promise<void> => {
    stopTimers();
    const next = pending;
    pending = null;
    if (next !== null) {
      await options.write(next.value);
    }
  };

  return {
    change: (value) => {
      pending = { value };
      if (pause !== null) {
        clearTimeout(pause);
      }
      pause = setTimeout(() => void flush(), options.pauseMs);
      longest ??= setTimeout(() => void flush(), options.maxWaitMs);
    },
    flush,
    cancel: () => {
      stopTimers();
      pending = null;
    },
  };
}
