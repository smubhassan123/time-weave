/**
 * The latest value of something that changes with every render, for code that outlives a render
 * (an editor made once, whose callbacks must see the current lists). `set` is called from an
 * effect; `get` is called when the code runs, never while rendering.
 */
export interface Latest<T> {
  readonly get: () => T;
  readonly set: (value: T) => void;
}

export function createLatest<T>(initial: T): Latest<T> {
  let current = initial;
  return {
    get: () => current,
    set: (value) => {
      current = value;
    },
  };
}
