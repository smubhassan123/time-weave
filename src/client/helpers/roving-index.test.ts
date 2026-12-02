import { describe, expect, it } from 'vitest';

import { rovingIndex } from './roving-index';

describe('rovingIndex', () => {
  it('moves forward and back, wrapping at the ends', () => {
    expect(rovingIndex('ArrowRight', 0, 3)).toBe(1);
    expect(rovingIndex('ArrowDown', 2, 3)).toBe(0);
    expect(rovingIndex('ArrowLeft', 1, 3)).toBe(0);
    expect(rovingIndex('ArrowUp', 0, 3)).toBe(2);
  });

  it('jumps to the first and last option', () => {
    expect(rovingIndex('Home', 2, 4)).toBe(0);
    expect(rovingIndex('End', 0, 4)).toBe(3);
  });

  it('ignores other keys', () => {
    expect(rovingIndex('Tab', 1, 3)).toBeNull();
    expect(rovingIndex('a', 1, 3)).toBeNull();
  });
});
