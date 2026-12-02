export interface MinHeap<T> {
  readonly size: number;
  push: (item: T) => void;
  /** Removes and returns the smallest item, or `undefined` when the heap is empty. */
  pop: () => T | undefined;
}

/** A binary min-heap ordered by `compare` (negative when `a` goes before `b`). */
export function createMinHeap<T>(compare: (a: T, b: T) => number): MinHeap<T> {
  const items: T[] = [];

  const before = (i: number, j: number): boolean => {
    const [a, b] = [items[i], items[j]];
    return a !== undefined && b !== undefined && compare(a, b) < 0;
  };
  const swap = (i: number, j: number): void => {
    const [a, b] = [items[i], items[j]];
    if (a !== undefined && b !== undefined) {
      [items[i], items[j]] = [b, a];
    }
  };

  return {
    get size() {
      return items.length;
    },
    push(item) {
      items.push(item);
      for (let i = items.length - 1, parent = (i - 1) >> 1; i > 0 && before(i, parent);) {
        swap(i, parent);
        i = parent;
        parent = (i - 1) >> 1;
      }
    },
    pop() {
      const top = items[0];
      const last = items.pop();
      if (last === undefined || top === undefined) {
        return undefined;
      }
      if (items.length > 0) {
        items[0] = last;
        for (let i = 0; ;) {
          const [left, right] = [2 * i + 1, 2 * i + 2];
          let smallest = i;
          if (left < items.length && before(left, smallest)) {
            smallest = left;
          }
          if (right < items.length && before(right, smallest)) {
            smallest = right;
          }
          if (smallest === i) {
            break;
          }
          swap(i, smallest);
          i = smallest;
        }
      }
      return top;
    },
  };
}
