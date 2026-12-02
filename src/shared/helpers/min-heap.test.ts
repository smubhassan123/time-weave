import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createMinHeap } from './min-heap';

const ascending = (a: number, b: number): number => a - b;

describe('createMinHeap', () => {
  it('pops undefined when empty', () => {
    const heap = createMinHeap(ascending);
    expect(heap.size).toBe(0);
    expect(heap.pop()).toBeUndefined();
  });

  it('pops items in order, whatever the push order and duplicates', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -50, max: 50 })), (values) => {
        const heap = createMinHeap(ascending);
        values.forEach((value) => {
          heap.push(value);
        });
        expect(heap.size).toBe(values.length);
        const popped: number[] = [];
        for (let next = heap.pop(); next !== undefined; next = heap.pop()) {
          popped.push(next);
        }
        expect(popped).toEqual([...values].sort(ascending));
      }),
    );
  });

  it('keeps order when pushes and pops are interleaved', () => {
    const heap = createMinHeap(ascending);
    [5, 1, 4].forEach((value) => {
      heap.push(value);
    });
    expect(heap.pop()).toBe(1);
    heap.push(0);
    heap.push(9);
    expect([heap.pop(), heap.pop(), heap.pop(), heap.pop()]).toEqual([0, 4, 5, 9]);
  });
});
