import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { DecimalError, formatDecimal, parseDecimal } from '@/shared/helpers';

import {
  addRational,
  compareRational,
  formatRational,
  negateRational,
  parseRational,
  RationalError,
  rationalFromDecimal,
  scaleRational,
  ZERO,
} from './rational';
import type { Rational } from './rational';

const canonicalDecimal = fc
  .tuple(fc.bigInt({ min: -(10n ** 40n), max: 10n ** 40n }), fc.integer({ min: 0, max: 30 }))
  .map(([unscaled, scale]) => formatDecimal({ unscaled, scale }));

const rational = canonicalDecimal.map(parseRational);

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

describe('parseRational', () => {
  it('reads decimal text as a normalized fraction', () => {
    expect(parseRational('0')).toEqual({ num: 0n, den: 1n });
    expect(parseRational('-0.0')).toEqual({ num: 0n, den: 1n });
    expect(parseRational('0.5')).toEqual({ num: 1n, den: 2n });
    expect(parseRational('-0.25')).toEqual({ num: -1n, den: 4n });
    expect(parseRational('1.50')).toEqual({ num: 3n, den: 2n });
    expect(parseRational('-42521587200')).toEqual({ num: -42521587200n, den: 1n });
  });

  it.each(['NaN', 'Infinity', '-Infinity', ''])('rejects %j', (text) => {
    expect(() => parseRational(text)).toThrow(DecimalError);
  });

  it.each([' ', ' 1', '1 ', '+4', '1e3', '007', '.5', '5.', '1/3', '0x10', 'nan'])(
    'rejects %j',
    (text) => {
      expect(() => parseRational(text)).toThrow(DecimalError);
    },
  );

  it('keeps values far beyond 2^53 exact', () => {
    const text = '-9007199254740993.000000000000000000001';
    expect(formatRational(parseRational(text))).toBe(text);
  });
});

describe('rationalFromDecimal', () => {
  it('agrees with parseRational', () => {
    fc.assert(
      fc.property(canonicalDecimal, (text) => {
        expect(rationalFromDecimal(parseDecimal(text))).toEqual(parseRational(text));
      }),
    );
  });
});

describe('formatRational', () => {
  it('writes the canonical decimal text', () => {
    expect(formatRational(ZERO)).toBe('0');
    expect(formatRational({ num: 1n, den: 2n })).toBe('0.5');
    expect(formatRational({ num: -1n, den: 8n })).toBe('-0.125');
    expect(formatRational({ num: 7n, den: 1n })).toBe('7');
    expect(formatRational({ num: 3n, den: 20n })).toBe('0.15');
  });

  it('throws for a value that is not a terminating decimal', () => {
    expect(() => formatRational({ num: 1n, den: 3n })).toThrow(RationalError);
    expect(() => formatRational({ num: 1n, den: 6n })).toThrow(/not a terminating decimal/);
  });

  it('round trips every canonical decimal string', () => {
    fc.assert(
      fc.property(canonicalDecimal, (text) => {
        expect(formatRational(parseRational(text))).toBe(text);
      }),
    );
  });

  it('round trips the sum of two decimals', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        const sum = addRational(a, b);
        expect(parseRational(formatRational(sum))).toEqual(sum);
      }),
    );
  });
});

describe('normalization', () => {
  it('keeps den positive, the fraction in lowest terms, and zero as 0/1', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        for (const value of [a, b, addRational(a, b), negateRational(a)]) {
          expect(value.den > 0n).toBe(true);
          expect(gcd(value.num, value.den)).toBe(value.num === 0n ? value.den : 1n);
          if (value.num === 0n) {
            expect(value).toEqual(ZERO);
          }
        }
      }),
    );
  });

  it('makes equal values structurally equal', () => {
    expect(addRational(parseRational('0.1'), parseRational('0.2'))).toEqual(parseRational('0.3'));
    expect(addRational(parseRational('0.5'), parseRational('-0.5'))).toEqual(ZERO);
  });
});

describe('addRational', () => {
  it('is exact where floating point is not', () => {
    expect(formatRational(addRational(parseRational('0.1'), parseRational('0.2')))).toBe('0.3');
  });

  it('is commutative', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        expect(addRational(a, b)).toEqual(addRational(b, a));
      }),
    );
  });

  it('is associative', () => {
    fc.assert(
      fc.property(rational, rational, rational, (a, b, c) => {
        expect(addRational(addRational(a, b), c)).toEqual(addRational(a, addRational(b, c)));
      }),
    );
  });

  it('has zero as its identity', () => {
    fc.assert(
      fc.property(rational, (a) => {
        expect(addRational(a, ZERO)).toEqual(a);
        expect(addRational(ZERO, a)).toEqual(a);
      }),
    );
  });

  it('has negation as its inverse', () => {
    fc.assert(
      fc.property(rational, (a) => {
        expect(addRational(a, negateRational(a))).toEqual(ZERO);
      }),
    );
  });
});

describe('negateRational', () => {
  it('is its own inverse', () => {
    fc.assert(
      fc.property(rational, (a) => {
        expect(negateRational(negateRational(a))).toEqual(a);
      }),
    );
  });

  it('keeps zero as 0/1', () => {
    expect(negateRational(ZERO)).toEqual(ZERO);
  });
});

describe('compareRational', () => {
  it('orders values of different denominators exactly', () => {
    const cmp = (a: string, b: string): number =>
      compareRational(parseRational(a), parseRational(b));
    expect(cmp('1', '2')).toBe(-1);
    expect(cmp('2', '1')).toBe(1);
    expect(cmp('1.5', '1.50')).toBe(0);
    expect(cmp('0.1', '0.10000000000000000000001')).toBe(-1);
    expect(cmp('-1', '-0.5')).toBe(-1);
    expect(cmp('9007199254740993', '9007199254740992')).toBe(1);
  });

  it('is reflexive and antisymmetric', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        expect(compareRational(a, a)).toBe(0);
        // Equal values (1/2 and 2/4) compare to 0; `0 -` keeps that +0, where `-` would give -0.
        expect(compareRational(a, b)).toBe(0 - compareRational(b, a));
      }),
    );
  });

  it('is transitive', () => {
    fc.assert(
      fc.property(rational, rational, rational, (a, b, c) => {
        if (compareRational(a, b) <= 0 && compareRational(b, c) <= 0) {
          expect(compareRational(a, c)).toBeLessThanOrEqual(0);
        }
      }),
    );
  });

  it('is total and agrees with the sign of the difference', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        const difference: Rational = addRational(a, negateRational(b));
        const sign = difference.num < 0n ? -1 : difference.num > 0n ? 1 : 0;
        expect(compareRational(a, b)).toBe(sign);
      }),
    );
  });

  it('is zero exactly for structurally equal values', () => {
    fc.assert(
      fc.property(rational, rational, (a, b) => {
        expect(compareRational(a, b) === 0).toBe(a.num === b.num && a.den === b.den);
      }),
    );
  });

  it('is preserved by adding the same value to both sides', () => {
    fc.assert(
      fc.property(rational, rational, rational, (a, b, c) => {
        expect(compareRational(addRational(a, c), addRational(b, c))).toBe(compareRational(a, b));
      }),
    );
  });

  it('makes addition monotone', () => {
    fc.assert(
      fc.property(rational, rational, rational, rational, (a, b, c, d) => {
        if (compareRational(a, b) <= 0 && compareRational(c, d) <= 0) {
          expect(compareRational(addRational(a, c), addRational(b, d))).toBeLessThanOrEqual(0);
        }
      }),
    );
  });
});

describe('scaleRational', () => {
  it('multiplies exactly and keeps the value normalized', () => {
    expect(scaleRational(parseRational('1.5'), 60n)).toEqual(parseRational('90'));
    expect(scaleRational(parseRational('0.001'), 86_400n)).toEqual(parseRational('86.4'));
    expect(scaleRational(parseRational('-2.5'), 2n)).toEqual(parseRational('-5'));
    expect(scaleRational(parseRational('7'), 0n)).toEqual(ZERO);
  });

  it('is repeated addition', () => {
    fc.assert(
      fc.property(rational, fc.integer({ min: 0, max: 20 }), (a, times) => {
        let sum = ZERO;
        for (let i = 0; i < times; i += 1) {
          sum = addRational(sum, a);
        }
        expect(scaleRational(a, BigInt(times))).toEqual(sum);
      }),
    );
  });
});
