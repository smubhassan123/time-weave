import { describe, expect, it } from 'vitest';

import { assignColumns } from './columns';

describe('assigning columns', () => {
  it('puts stretches that do not overlap in the same column', () => {
    expect(
      assignColumns(
        [
          { start: 0, end: 10 },
          { start: 10, end: 20 },
          { start: 25, end: 30 },
        ],
        3,
      ),
    ).toEqual([0, 0, 0]);
  });

  it('moves a stretch that overlaps to the next free column, and reuses a column once it is free', () => {
    expect(
      assignColumns(
        [
          { start: 0, end: 50 },
          { start: 10, end: 20 },
          { start: 30, end: 40 },
          { start: 60, end: 70 },
        ],
        3,
      ),
    ).toEqual([0, 1, 1, 0]);
  });

  it('gives null to a stretch that fits in no column', () => {
    expect(
      assignColumns(
        [
          { start: 0, end: 50 },
          { start: 1, end: 50 },
          { start: 2, end: 50 },
        ],
        2,
      ),
    ).toEqual([0, 1, null]);
  });
});
