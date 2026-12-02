import { describe, expect, it } from 'vitest';

import { compareText } from './compare-text';

describe('compareText', () => {
  it('orders by code unit, not by locale', () => {
    expect(compareText('a', 'b')).toBe(-1);
    expect(compareText('b', 'a')).toBe(1);
    expect(compareText('a', 'a')).toBe(0);
    expect(compareText('B', 'a')).toBe(-1);
    expect(compareText('e1:end', 'e1:start')).toBe(-1);
  });

  it('sorts a list the same way whatever the input order', () => {
    expect(['b', 'a', 'C'].sort(compareText)).toEqual(['C', 'a', 'b']);
  });
});
