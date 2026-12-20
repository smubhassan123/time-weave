import { describe, expect, it } from 'vitest';

import { joinNames } from './join-names';

const words = { join: '{from} → {to}', more: '{names} and {count} more' };

describe('joinNames', () => {
  it('is null for no names', () => {
    expect(joinNames([], 3, words)).toBeNull();
  });

  it('gives one name as it is, and up to three joined', () => {
    expect(joinNames(['A'], 3, words)).toBe('A');
    expect(joinNames(['A', 'B'], 3, words)).toBe('A → B');
    expect(joinNames(['A', 'B', 'C'], 3, words)).toBe('A → B → C');
  });

  it('keeps the first three and counts the rest', () => {
    expect(joinNames(['A', 'B', 'C', 'D'], 3, words)).toBe('A → B → C and 1 more');
    expect(joinNames(['A', 'B', 'C', 'D', 'E', 'F'], 3, words)).toBe('A → B → C and 3 more');
  });
});
