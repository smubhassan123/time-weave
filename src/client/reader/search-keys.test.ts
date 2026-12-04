import { describe, expect, it } from 'vitest';

import { arrowTarget } from './search-keys';

describe('the arrow keys on the search page', () => {
  it('move down from the field through the results and stop at the last', () => {
    expect(arrowTarget('ArrowDown', -1, 3)).toBe(0);
    expect(arrowTarget('ArrowDown', 0, 3)).toBe(1);
    expect(arrowTarget('ArrowDown', 2, 3)).toBe(2);
  });

  it('move up through the results to the field, and no further', () => {
    expect(arrowTarget('ArrowUp', 2, 3)).toBe(1);
    expect(arrowTarget('ArrowUp', 0, 3)).toBe(-1);
    expect(arrowTarget('ArrowUp', -1, 3)).toBeNull();
  });

  it('leave every other key, and a page with no results, alone', () => {
    expect(arrowTarget('Enter', 0, 3)).toBeNull();
    expect(arrowTarget('ArrowDown', -1, 0)).toBeNull();
  });
});
