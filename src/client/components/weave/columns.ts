/** A stretch of the canvas that needs its own place along one axis, in pixels from the top. */
export interface Stretch {
  readonly start: number;
  readonly end: number;
}

/**
 * Gives each stretch the first column in which it overlaps no stretch already there, taking them
 * in the order given (the earlier ones win a column). A stretch that fits in none of the
 * `columns` gets `null`. This is the one way the weave staggers things that would overlap: the
 * names of periods, and the brackets of wide windows.
 */
export function assignColumns(stretches: readonly Stretch[], columns: number): (number | null)[] {
  const ends: number[] = [];
  return stretches.map(({ start, end }) => {
    const column = ends.findIndex((last) => last <= start);
    const at = column >= 0 ? column : ends.length < columns ? ends.length : null;
    if (at !== null) {
      ends[at] = end;
    }
    return at;
  });
}
