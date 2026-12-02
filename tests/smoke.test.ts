import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

describe('tooling smoke test', () => {
  it('runs a Vitest assertion', () => {
    expect(1 + 1).toBe(2);
  });

  it('runs a fast-check property', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        expect(a + b).toBe(b + a);
      }),
    );
  });
});
