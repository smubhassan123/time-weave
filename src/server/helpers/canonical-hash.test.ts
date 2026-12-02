import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { canonicalJson, hashJson } from './canonical-hash';

describe('canonicalJson', () => {
  it('sorts keys at every depth and keeps array order', () => {
    expect(canonicalJson({ b: [{ z: 1, a: 2 }, 3], a: null })).toBe(
      '{"a":null,"b":[{"a":2,"z":1},3]}',
    );
  });

  it('does not depend on the order keys were inserted in (property)', () => {
    const json = fc.jsonValue();
    fc.assert(
      fc.property(json, (value) => {
        const reversed = JSON.parse(canonicalJson(value)) as unknown;
        const shuffle = (v: unknown): unknown =>
          Array.isArray(v)
            ? v.map(shuffle)
            : v !== null && typeof v === 'object'
              ? Object.fromEntries(
                  Object.entries(v)
                    .reverse()
                    .map(([k, inner]) => [k, shuffle(inner)]),
                )
              : v;
        expect(canonicalJson(shuffle(reversed))).toBe(canonicalJson(value));
      }),
    );
  });
});

describe('hashJson', () => {
  it('is 64 lowercase hex digits and the same for the same data', () => {
    expect(hashJson({ a: 1, b: 2 })).toMatch(/^[0-9a-f]{64}$/);
    expect(hashJson({ a: 1, b: 2 })).toBe(hashJson({ b: 2, a: 1 }));
  });

  it('changes when the data changes, and when an array is reordered', () => {
    expect(hashJson({ a: 1 })).not.toBe(hashJson({ a: 2 }));
    expect(hashJson([1, 2])).not.toBe(hashJson([2, 1]));
  });

  it('matches a known SHA-256', () => {
    // sha256 of the text {"a":1}
    expect(hashJson({ a: 1 })).toBe(
      '015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862',
    );
  });
});
